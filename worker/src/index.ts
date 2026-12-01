import { Hono } from 'hono';
import { resolveAllowedOrigin, verifyBearerToken } from './lib/auth';
import {
  deleteItemById,
  findItemById,
  findItemBySha256,
  getFacets,
  listItems,
  updateSyncState,
  upsertItem,
} from './lib/db';
import { contentTypeFromKey, extensionFromMime, sha256Hex, shortHash16 } from './lib/hash';
import {
  buildInboxFilename,
  buildSafeTitle,
  generateMarkdown,
  normalizeAuthor,
  normalizeColors,
} from './lib/markdown';
import { syncToSecondBrain } from './lib/second-brain';
import {
  buildPublicMediaUrl,
  buildR2Keys,
  detectSourceKind,
  extractDomain,
  IMMUTABLE_CACHE_CONTROL,
  MARKDOWN_CACHE_CONTROL,
} from './lib/storage';
import { sanitizeTopics } from './lib/topics';
import { analyzeImageWithVision } from './lib/vision';
import type { Env, ItemDTO, ItemType } from './types';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const app = new Hono<{ Bindings: Env }>();

function parseItemType(raw: unknown, hasImage: boolean, hasUrl: boolean): ItemType {
  if (raw === 'image' || raw === 'link' || raw === 'note' || raw === 'page') {
    return raw;
  }
  if (hasImage) {
    return 'image';
  }
  if (hasUrl) {
    return 'link';
  }
  return 'note';
}

function parseInteger(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') {
    return null;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function parseTopicsInput(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return sanitizeTopics(raw.map((v) => String(v)), 5);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return sanitizeTopics(parsed.map((v) => String(v)), 5);
        }
      } catch {
        // Fallback to comma-separated string
      }
    }
    return sanitizeTopics(trimmed, 5);
  }
  return [];
}

// Configurable CORS middleware
app.use('*', async (c, next) => {
  const origin = c.req.header('Origin');
  const allowed = resolveAllowedOrigin(origin, c.env.ALLOWED_ORIGINS);

  if (c.req.method === 'OPTIONS') {
    const headers: Record<string, string> = {
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
    };
    if (allowed) {
      headers['Access-Control-Allow-Origin'] = allowed;
    }
    return new Response(null, { status: 204, headers });
  }

  await next();
  if (allowed) {
    c.res.headers.set('Access-Control-Allow-Origin', allowed);
    c.res.headers.append('Vary', 'Origin');
  }
});

// Public health check
app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'mindvault-api', timestamp: new Date().toISOString() });
});

// Public R2 fallback endpoint for serving media & .md mirrors
app.get('/media/*', async (c) => {
  const prefix = '/media/';
  const rawPath = c.req.path.startsWith(prefix) ? c.req.path.slice(prefix.length) : '';
  const key = decodeURIComponent(rawPath).replace(/^\/+/, '');
  if (!key || key.includes('..') || key.includes('\\')) {
    return c.json({ error: 'Invalid media key' }, 400);
  }

  const obj = await c.env.MEDIA_BUCKET.get(key);
  if (!obj) {
    return c.json({ error: 'Object not found' }, 404);
  }

  const etag = obj.httpEtag;
  const ifNoneMatch = c.req.header('If-None-Match');
  if (ifNoneMatch && etag && ifNoneMatch === etag) {
    return new Response(null, { status: 304 });
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  if (!headers.get('Content-Type')) {
    headers.set('Content-Type', contentTypeFromKey(key));
  }
  if (!headers.get('Cache-Control')) {
    headers.set(
      'Cache-Control',
      key.endsWith('.md') ? MARKDOWN_CACHE_CONTROL : IMMUTABLE_CACHE_CONTROL,
    );
  }
  if (etag) {
    headers.set('ETag', etag);
  }

  const allowed = resolveAllowedOrigin(c.req.header('Origin'), c.env.ALLOWED_ORIGINS);
  if (allowed) {
    headers.set('Access-Control-Allow-Origin', allowed);
  }

  return new Response(obj.body, { status: 200, headers });
});

// Bearer auth protection for all /api/items* and /api/facets routes
app.use('/api/items', async (c, next) => {
  if (!verifyBearerToken(c.req.header('Authorization'), c.env.API_TOKEN)) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  await next();
});
app.use('/api/items/*', async (c, next) => {
  if (!verifyBearerToken(c.req.header('Authorization'), c.env.API_TOKEN)) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  await next();
});
app.use('/api/facets', async (c, next) => {
  if (!verifyBearerToken(c.req.header('Authorization'), c.env.API_TOKEN)) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  await next();
});

// GET /api/facets
app.get('/api/facets', async (c) => {
  const facets = await getFacets(c.env.DB);
  return c.json(facets);
});

// GET /api/items
app.get('/api/items', async (c) => {
  const page = Math.max(1, Number(c.req.query('page') ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') ?? 60) || 60));

  const result = await listItems(c.env.DB, {
    q: c.req.query('q'),
    tag: c.req.query('tag') ?? c.req.query('topic'),
    color: c.req.query('color'),
    author: c.req.query('author'),
    domain: c.req.query('domain'),
    type: c.req.query('type'),
    source: c.req.query('source'),
    page,
    limit,
  });

  return c.json(result);
});

// GET /api/items/:id
app.get('/api/items/:id', async (c) => {
  const item = await findItemById(c.env.DB, c.req.param('id'));
  if (!item) {
    return c.json({ error: 'Item not found' }, 404);
  }
  return c.json({ item });
});

// POST /api/items
app.post('/api/items', async (c) => {
  const contentType = c.req.header('Content-Type') ?? '';
  let imageBytes: Uint8Array | null = null;
  let thumbBytes: Uint8Array | null = null;
  let imageMime = '';
  let rawTitle = '';
  let userNote = '';
  let tweetText = '';
  let author = '';
  let authorName = '';
  let sourceUrl = '';
  let explicitSourceKind = '';
  let explicitItemType = '';
  let rawTopics: unknown = [];
  let rawColors: string[] = [];
  let width: number | null = null;
  let height: number | null = null;

  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData();
    const imageFile = form.get('image');
    const thumbFile = form.get('thumb');

    if (imageFile && typeof imageFile !== 'string') {
      const fileObj = imageFile as unknown as File;
      const buf = await fileObj.arrayBuffer();
      if (buf.byteLength > 0) {
        imageBytes = new Uint8Array(buf);
        imageMime = fileObj.type || 'image/jpeg';
      }
    }
    if (thumbFile && typeof thumbFile !== 'string') {
      const thumbObj = thumbFile as unknown as File;
      const buf = await thumbObj.arrayBuffer();
      if (buf.byteLength > 0) {
        thumbBytes = new Uint8Array(buf);
      }
    }

    rawTitle = String(form.get('title') ?? '');
    userNote = String(form.get('user_note') ?? form.get('note') ?? '');
    tweetText = String(form.get('tweet_text') ?? '');
    author = String(form.get('author') ?? '');
    authorName = String(form.get('author_name') ?? '');
    sourceUrl = String(form.get('source_url') ?? '');
    explicitSourceKind = String(form.get('source_kind') ?? '');
    explicitItemType = String(form.get('item_type') ?? '');
    rawTopics = form.get('topics') ?? form.get('tags') ?? '';
    const colorsVal = form.get('colors');
    if (typeof colorsVal === 'string' && colorsVal.trim()) {
      rawColors = colorsVal.startsWith('[')
        ? (JSON.parse(colorsVal) as string[])
        : colorsVal.split(',');
    }
    width = parseInteger(form.get('width'));
    height = parseInteger(form.get('height'));
  } else {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return c.json({ error: 'Invalid request body' }, 400);
    }
    rawTitle = String(body.title ?? '');
    userNote = String(body.user_note ?? body.note ?? '');
    tweetText = String(body.tweet_text ?? '');
    author = String(body.author ?? '');
    authorName = String(body.author_name ?? '');
    sourceUrl = String(body.source_url ?? '');
    explicitSourceKind = String(body.source_kind ?? '');
    explicitItemType = String(body.item_type ?? '');
    rawTopics = body.topics ?? body.tags ?? [];
    if (Array.isArray(body.colors)) {
      rawColors = body.colors.map((v) => String(v));
    }
    width = parseInteger(body.width);
    height = parseInteger(body.height);
  }

  const hasImage = Boolean(imageBytes && imageBytes.byteLength > 0);
  if (imageBytes && imageBytes.byteLength > MAX_IMAGE_BYTES) {
    return c.json({ error: 'Imagem excede o limite de 10 MB.' }, 413);
  }
  if (!hasImage && !sourceUrl.trim() && !userNote.trim() && !tweetText.trim() && !rawTitle.trim()) {
    return c.json({ error: 'Provide an image, source_url, note, or title' }, 400);
  }

  const nowIso = new Date().toISOString();
  const sha256 = hasImage
    ? await sha256Hex(imageBytes!)
    : await sha256Hex(
        JSON.stringify({
          sourceUrl: sourceUrl.trim(),
          title: rawTitle.trim(),
          userNote: userNote.trim(),
          tweetText: tweetText.trim(),
        }),
      );
  const shortHash = shortHash16(sha256);

  // Deduplication check: if SHA-256 already exists, reuse existing ID & paths to overwrite/update cleanly
  const existing = await findItemBySha256(c.env.DB, sha256);

  const sourceKind = detectSourceKind(sourceUrl, existing?.source_kind || explicitSourceKind);
  const domain = extractDomain(sourceUrl) || existing?.domain || '';
  const itemType = parseItemType(explicitItemType || existing?.item_type, hasImage, Boolean(sourceUrl.trim()));
  const ext = hasImage ? extensionFromMime(imageMime, sourceUrl) : '';

  const keys = existing
    ? {
        imageKey: existing.image_key || (hasImage ? buildR2Keys({ sourceKind, createdAtIso: existing.created_at, shortHash, ext, hasImage }).imageKey : ''),
        thumbKey: existing.thumb_key || (hasImage ? buildR2Keys({ sourceKind, createdAtIso: existing.created_at, shortHash, ext, hasImage }).thumbKey : ''),
        mdKey: existing.md_key,
      }
    : buildR2Keys({
        sourceKind,
        createdAtIso: nowIso,
        shortHash,
        ext,
        hasImage,
      });

  // Optional AI Vision enrichment (only on new image or when AI fields are still empty)
  let vision = null;
  if (hasImage && (!existing || !existing.ai_description)) {
    vision = await analyzeImageWithVision(c.env, imageBytes!, imageMime || 'image/jpeg');
  }

  const normalizedAuthor = normalizeAuthor(author || existing?.author);
  const mergedTopics = sanitizeTopics(
    [
      ...parseTopicsInput(rawTopics),
      ...(existing?.topics ?? []),
      ...(vision?.topics ?? []),
    ],
    5,
  );
  const finalTopics = mergedTopics.length > 0 ? mergedTopics : ['mindvault'];
  const finalColors = normalizeColors([
    ...rawColors,
    ...(vision?.colors ?? []),
    ...(existing?.colors ?? []),
  ]);

  const finalTitle = buildSafeTitle({
    rawTitle: rawTitle.trim() || vision?.title || existing?.title,
    userNote: userNote.trim() || existing?.user_note,
    tweetText: tweetText.trim() || existing?.tweet_text,
    author: normalizedAuthor,
    domain,
    shortHash,
  });

  const finalNote = userNote.trim() || existing?.user_note || '';
  const finalTweetText = tweetText.trim() || existing?.tweet_text || '';
  const finalAiDesc = vision?.description || existing?.ai_description || '';
  const finalOcr = vision?.ocr_text || existing?.ocr_text || '';
  const createdAt = existing?.created_at ?? nowIso;

  const requestOrigin = new URL(c.req.url).origin;
  const imageUrl = keys.imageKey
    ? buildPublicMediaUrl(keys.imageKey, c.env.PUBLIC_MEDIA_BASE_URL, requestOrigin)
    : '';
  const thumbUrl =
    hasImage && (thumbBytes || existing?.thumb_key)
      ? buildPublicMediaUrl(keys.thumbKey, c.env.PUBLIC_MEDIA_BASE_URL, requestOrigin)
      : imageUrl;

  const markdown = generateMarkdown({
    title: finalTitle,
    createdAt,
    updatedAt: nowIso,
    author: normalizedAuthor,
    sourceUrl: sourceUrl.trim() || existing?.source_url || '',
    imageUrl,
    sha256,
    shortHash,
    topics: finalTopics,
    colors: finalColors,
    userNote: finalNote,
    tweetText: finalTweetText,
    aiDescription: finalAiDesc,
    ocrText: finalOcr,
    domain,
    indexNoteName: c.env.SECOND_BRAIN_INDEX_NOTE,
  });

  // Upload objects to R2 (overwriting existing SHA keys without duplication)
  const r2Writes: Promise<unknown>[] = [];
  if (hasImage && keys.imageKey) {
    r2Writes.push(
      c.env.MEDIA_BUCKET.put(keys.imageKey, imageBytes!, {
        httpMetadata: {
          contentType: imageMime || contentTypeFromKey(keys.imageKey),
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        customMetadata: { sha256, shortHash },
      }),
    );
  }
  if (thumbBytes && keys.thumbKey) {
    r2Writes.push(
      c.env.MEDIA_BUCKET.put(keys.thumbKey, thumbBytes, {
        httpMetadata: {
          contentType: 'image/webp',
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        },
        customMetadata: { sha256, shortHash },
      }),
    );
  }
  r2Writes.push(
    c.env.MEDIA_BUCKET.put(keys.mdKey, markdown, {
      httpMetadata: {
        contentType: 'text/markdown; charset=utf-8',
        cacheControl: MARKDOWN_CACHE_CONTROL,
      },
      customMetadata: { sha256, shortHash },
    }),
  );
  await Promise.all(r2Writes);

  const inboxDir = (c.env.GITHUB_INBOX_DIR ?? '00-Inbox').replace(/^\/+|\/+$/g, '');
  const githubPath =
    existing?.github_path || `${inboxDir}/${buildInboxFilename(createdAt, finalTitle, shortHash)}`;

  const item: ItemDTO = {
    id: existing?.id ?? crypto.randomUUID(),
    sha256,
    short_hash: shortHash,
    item_type: itemType,
    source_kind: sourceKind,
    title: finalTitle,
    user_note: finalNote,
    tweet_text: finalTweetText,
    ai_description: finalAiDesc,
    ocr_text: finalOcr,
    author: normalizedAuthor,
    author_name: authorName.trim() || existing?.author_name || '',
    source_url: sourceUrl.trim() || existing?.source_url || '',
    domain,
    image_key: keys.imageKey,
    thumb_key: thumbBytes || existing?.thumb_key ? keys.thumbKey : '',
    md_key: keys.mdKey,
    image_url: imageUrl,
    thumb_url: thumbUrl,
    mime_type: imageMime || existing?.mime_type || '',
    width: width ?? existing?.width ?? null,
    height: height ?? existing?.height ?? null,
    size_bytes: imageBytes?.byteLength ?? existing?.size_bytes ?? 0,
    topics: finalTopics,
    colors: finalColors,
    markdown_content: markdown,
    github_path: githubPath,
    github_sha: existing?.github_sha ?? '',
    sb_sync_status: 'pending',
    sb_sync_error: '',
    created_at: createdAt,
    updated_at: nowIso,
  };

  await upsertItem(c.env.DB, item);

  const syncRes = await syncToSecondBrain(c.env, {
    event: existing ? 'item.updated' : 'item.created',
    item,
    commitMessage: `mindvault: ${existing ? 'atualiza' : 'salva'} ${finalTitle.slice(0, 60)}`,
  });

  const sbStatus =
    syncRes.githubStatus === 'failed' ||
    syncRes.gatewayStatus === 'failed' ||
    syncRes.webhookStatus === 'failed'
      ? 'failed'
      : syncRes.githubStatus === 'synced' ||
          syncRes.gatewayStatus === 'synced' ||
          syncRes.webhookStatus === 'synced'
        ? 'synced'
        : 'skipped';
  const sbError = [syncRes.githubError, syncRes.gatewayError, syncRes.webhookError]
    .filter(Boolean)
    .join(' | ');

  item.github_sha = syncRes.githubSha;
  item.sb_sync_status = sbStatus;
  item.sb_sync_error = sbError;
  await updateSyncState(c.env.DB, item.id, {
    github_sha: item.github_sha,
    sb_sync_status: item.sb_sync_status,
    sb_sync_error: item.sb_sync_error,
  });

  return c.json({ item, deduplicated: Boolean(existing) }, existing ? 200 : 201);
});

// PATCH /api/items/:id
app.patch('/api/items/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await findItemById(c.env.DB, id);
  if (!existing) {
    return c.json({ error: 'Item not found' }, 404);
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  const nowIso = new Date().toISOString();
  const nextNote =
    body.user_note !== undefined || body.note !== undefined
      ? String(body.user_note ?? body.note ?? '')
      : existing.user_note;
  const nextTopics =
    body.topics !== undefined || body.tags !== undefined
      ? parseTopicsInput(body.topics ?? body.tags)
      : existing.topics;
  const finalTopics = nextTopics.length > 0 ? nextTopics : ['mindvault'];
  const nextTitle =
    body.title !== undefined
      ? buildSafeTitle({
          rawTitle: String(body.title ?? ''),
          userNote: nextNote,
          tweetText: existing.tweet_text,
          author: existing.author,
          domain: existing.domain,
          shortHash: existing.short_hash,
        })
      : existing.title;
  const nextColors =
    body.colors !== undefined && Array.isArray(body.colors)
      ? normalizeColors(body.colors.map((v) => String(v)))
      : existing.colors;

  const markdown = generateMarkdown({
    title: nextTitle,
    createdAt: existing.created_at,
    updatedAt: nowIso,
    author: existing.author,
    sourceUrl: existing.source_url,
    imageUrl: existing.image_url,
    sha256: existing.sha256,
    shortHash: existing.short_hash,
    topics: finalTopics,
    colors: nextColors,
    userNote: nextNote,
    tweetText: existing.tweet_text,
    aiDescription: existing.ai_description,
    ocrText: existing.ocr_text,
    domain: existing.domain,
    indexNoteName: c.env.SECOND_BRAIN_INDEX_NOTE,
  });

  if (existing.md_key) {
    await c.env.MEDIA_BUCKET.put(existing.md_key, markdown, {
      httpMetadata: {
        contentType: 'text/markdown; charset=utf-8',
        cacheControl: MARKDOWN_CACHE_CONTROL,
      },
      customMetadata: { sha256: existing.sha256, shortHash: existing.short_hash },
    });
  }

  const updated: ItemDTO = {
    ...existing,
    title: nextTitle,
    user_note: nextNote,
    topics: finalTopics,
    colors: nextColors,
    markdown_content: markdown,
    updated_at: nowIso,
  };

  await upsertItem(c.env.DB, updated);

  const syncRes = await syncToSecondBrain(c.env, {
    event: 'item.updated',
    item: updated,
    commitMessage: `mindvault: atualiza ${updated.title.slice(0, 60)}`,
  });

  const sbStatus =
    syncRes.githubStatus === 'failed' ||
    syncRes.gatewayStatus === 'failed' ||
    syncRes.webhookStatus === 'failed'
      ? 'failed'
      : syncRes.githubStatus === 'synced' ||
          syncRes.gatewayStatus === 'synced' ||
          syncRes.webhookStatus === 'synced'
        ? 'synced'
        : 'skipped';
  const sbError = [syncRes.githubError, syncRes.gatewayError, syncRes.webhookError]
    .filter(Boolean)
    .join(' | ');

  updated.github_sha = syncRes.githubSha;
  updated.sb_sync_status = sbStatus;
  updated.sb_sync_error = sbError;
  await updateSyncState(c.env.DB, updated.id, {
    github_sha: updated.github_sha,
    sb_sync_status: updated.sb_sync_status,
    sb_sync_error: updated.sb_sync_error,
  });

  return c.json({ item: updated });
});

// DELETE /api/items/:id
app.delete('/api/items/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await findItemById(c.env.DB, id);
  if (!existing) {
    return c.json({ error: 'Item not found' }, 404);
  }

  const keysToDelete = [existing.image_key, existing.thumb_key, existing.md_key].filter(Boolean);
  if (keysToDelete.length > 0) {
    await c.env.MEDIA_BUCKET.delete(keysToDelete);
  }

  await deleteItemById(c.env.DB, id);
  return c.json({ deleted: true, id });
});

export default app;
