import type { ItemDTO, ItemRow } from '../types';

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

export function rowToDto(row: ItemRow): ItemDTO {
  return {
    id: row.id,
    sha256: row.sha256,
    short_hash: row.short_hash,
    item_type: row.item_type,
    source_kind: row.source_kind,
    title: row.title,
    user_note: row.user_note,
    tweet_text: row.tweet_text,
    ai_description: row.ai_description,
    ocr_text: row.ocr_text,
    author: row.author,
    author_name: row.author_name,
    source_url: row.source_url,
    domain: row.domain,
    image_key: row.image_key,
    thumb_key: row.thumb_key,
    md_key: row.md_key,
    image_url: row.image_url,
    thumb_url: row.thumb_url,
    mime_type: row.mime_type,
    width: row.width,
    height: row.height,
    size_bytes: row.size_bytes,
    topics: safeJsonArray(row.topics_json),
    colors: safeJsonArray(row.colors_json),
    markdown_content: row.markdown_content,
    github_path: row.github_path,
    github_sha: row.github_sha,
    sb_sync_status: row.sb_sync_status,
    sb_sync_error: row.sb_sync_error,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function findItemBySha256(db: D1Database, sha256: string): Promise<ItemDTO | null> {
  const row = await db
    .prepare('SELECT * FROM items WHERE sha256 = ?1 LIMIT 1')
    .bind(sha256)
    .first<ItemRow>();
  return row ? rowToDto(row) : null;
}

export async function findItemById(db: D1Database, id: string): Promise<ItemDTO | null> {
  const row = await db
    .prepare('SELECT * FROM items WHERE id = ?1 LIMIT 1')
    .bind(id)
    .first<ItemRow>();
  return row ? rowToDto(row) : null;
}

export async function upsertItem(db: D1Database, item: ItemDTO): Promise<void> {
  await db
    .prepare(
      `INSERT INTO items (
        id, sha256, short_hash, item_type, source_kind, title, user_note, tweet_text,
        ai_description, ocr_text, author, author_name, source_url, domain,
        image_key, thumb_key, md_key, image_url, thumb_url, mime_type,
        width, height, size_bytes, topics_json, colors_json, markdown_content,
        github_path, github_sha, sb_sync_status, sb_sync_error, created_at, updated_at
      ) VALUES (
        ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8,
        ?9, ?10, ?11, ?12, ?13, ?14,
        ?15, ?16, ?17, ?18, ?19, ?20,
        ?21, ?22, ?23, ?24, ?25, ?26,
        ?27, ?28, ?29, ?30, ?31, ?32
      )
      ON CONFLICT(sha256) DO UPDATE SET
        item_type = excluded.item_type,
        source_kind = excluded.source_kind,
        title = excluded.title,
        user_note = excluded.user_note,
        tweet_text = excluded.tweet_text,
        ai_description = excluded.ai_description,
        ocr_text = excluded.ocr_text,
        author = excluded.author,
        author_name = excluded.author_name,
        source_url = excluded.source_url,
        domain = excluded.domain,
        image_key = excluded.image_key,
        thumb_key = excluded.thumb_key,
        md_key = excluded.md_key,
        image_url = excluded.image_url,
        thumb_url = excluded.thumb_url,
        mime_type = excluded.mime_type,
        width = excluded.width,
        height = excluded.height,
        size_bytes = excluded.size_bytes,
        topics_json = excluded.topics_json,
        colors_json = excluded.colors_json,
        markdown_content = excluded.markdown_content,
        github_path = excluded.github_path,
        github_sha = excluded.github_sha,
        sb_sync_status = excluded.sb_sync_status,
        sb_sync_error = excluded.sb_sync_error,
        updated_at = excluded.updated_at`,
    )
    .bind(
      item.id,
      item.sha256,
      item.short_hash,
      item.item_type,
      item.source_kind,
      item.title,
      item.user_note,
      item.tweet_text,
      item.ai_description,
      item.ocr_text,
      item.author,
      item.author_name,
      item.source_url,
      item.domain,
      item.image_key,
      item.thumb_key,
      item.md_key,
      item.image_url,
      item.thumb_url,
      item.mime_type,
      item.width,
      item.height,
      item.size_bytes,
      JSON.stringify(item.topics),
      JSON.stringify(item.colors),
      item.markdown_content,
      item.github_path,
      item.github_sha,
      item.sb_sync_status,
      item.sb_sync_error,
      item.created_at,
      item.updated_at,
    )
    .run();
}

export async function updateSyncState(
  db: D1Database,
  id: string,
  state: { github_sha: string; sb_sync_status: string; sb_sync_error: string },
): Promise<void> {
  await db
    .prepare(
      'UPDATE items SET github_sha = ?1, sb_sync_status = ?2, sb_sync_error = ?3 WHERE id = ?4',
    )
    .bind(state.github_sha, state.sb_sync_status, state.sb_sync_error, id)
    .run();
}

export interface ListItemsQuery {
  q?: string;
  tag?: string;
  color?: string;
  author?: string;
  domain?: string;
  type?: string;
  source?: string;
  page: number;
  limit: number;
}

export async function listItems(
  db: D1Database,
  query: ListItemsQuery,
): Promise<{ items: ItemDTO[]; total: number; page: number; limit: number; hasMore: boolean }> {
  const conditions: string[] = [];
  const bindings: unknown[] = [];
  let idx = 1;

  if (query.q?.trim()) {
    const like = `%${query.q.trim().toLowerCase()}%`;
    conditions.push(
      `(LOWER(title) LIKE ?${idx} OR LOWER(user_note) LIKE ?${idx} OR LOWER(tweet_text) LIKE ?${idx} OR LOWER(ai_description) LIKE ?${idx} OR LOWER(ocr_text) LIKE ?${idx} OR LOWER(author) LIKE ?${idx} OR LOWER(domain) LIKE ?${idx} OR LOWER(topics_json) LIKE ?${idx})`,
    );
    bindings.push(like);
    idx += 1;
  }

  if (query.tag?.trim()) {
    const tagLike = `%"${query.tag.trim().toLowerCase()}"%`;
    conditions.push(`LOWER(topics_json) LIKE ?${idx}`);
    bindings.push(tagLike);
    idx += 1;
  }

  if (query.color?.trim()) {
    const normalized = query.color.trim().toLowerCase();
    const withHash = normalized.startsWith('#') ? normalized : `#${normalized}`;
    conditions.push(`LOWER(colors_json) LIKE ?${idx}`);
    bindings.push(`%"${withHash}"%`);
    idx += 1;
  }

  if (query.author?.trim()) {
    const author = query.author.trim().toLowerCase();
    conditions.push(`LOWER(author) LIKE ?${idx}`);
    bindings.push(`%${author}%`);
    idx += 1;
  }

  if (query.domain?.trim()) {
    conditions.push(`LOWER(domain) = ?${idx}`);
    bindings.push(query.domain.trim().toLowerCase().replace(/^www\./, ''));
    idx += 1;
  }

  if (query.type?.trim()) {
    conditions.push(`item_type = ?${idx}`);
    bindings.push(query.type.trim().toLowerCase());
    idx += 1;
  }

  if (query.source?.trim()) {
    conditions.push(`source_kind = ?${idx}`);
    bindings.push(query.source.trim().toLowerCase());
    idx += 1;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRow = await db
    .prepare(`SELECT COUNT(*) AS total FROM items ${whereClause}`)
    .bind(...bindings)
    .first<{ total: number }>();
  const total = Number(countRow?.total ?? 0);

  const offset = (query.page - 1) * query.limit;
  const rowsResult = await db
    .prepare(
      `SELECT * FROM items ${whereClause} ORDER BY created_at DESC LIMIT ?${idx} OFFSET ?${idx + 1}`,
    )
    .bind(...bindings, query.limit, offset)
    .all<ItemRow>();

  const items = (rowsResult.results ?? []).map(rowToDto);
  return {
    items,
    total,
    page: query.page,
    limit: query.limit,
    hasMore: offset + items.length < total,
  };
}

export async function getFacets(db: D1Database): Promise<{
  topics: Array<{ value: string; count: number }>;
  authors: Array<{ value: string; count: number }>;
  domains: Array<{ value: string; count: number }>;
  colors: Array<{ value: string; count: number }>;
  total: number;
}> {
  const rowsResult = await db
    .prepare('SELECT author, domain, topics_json, colors_json FROM items ORDER BY created_at DESC LIMIT 1000')
    .all<Pick<ItemRow, 'author' | 'domain' | 'topics_json' | 'colors_json'>>();

  const rows = rowsResult.results ?? [];
  const topicCounts = new Map<string, number>();
  const authorCounts = new Map<string, number>();
  const domainCounts = new Map<string, number>();
  const colorCounts = new Map<string, number>();

  for (const row of rows) {
    if (row.author) {
      authorCounts.set(row.author, (authorCounts.get(row.author) ?? 0) + 1);
    }
    if (row.domain) {
      domainCounts.set(row.domain, (domainCounts.get(row.domain) ?? 0) + 1);
    }
    for (const t of safeJsonArray(row.topics_json)) {
      topicCounts.set(t, (topicCounts.get(t) ?? 0) + 1);
    }
    for (const c of safeJsonArray(row.colors_json)) {
      colorCounts.set(c, (colorCounts.get(c) ?? 0) + 1);
    }
  }

  const sortMap = (m: Map<string, number>, max: number) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, max)
      .map(([value, count]) => ({ value, count }));

  return {
    topics: sortMap(topicCounts, 40),
    authors: sortMap(authorCounts, 30),
    domains: sortMap(domainCounts, 30),
    colors: sortMap(colorCounts, 24),
    total: rows.length,
  };
}

export async function deleteItemById(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM items WHERE id = ?1').bind(id).run();
}
