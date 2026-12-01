import { describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import type { Env } from '../src/types';

/** Lightweight in-memory R2Bucket mock for Worker HTTP tests. */
function createMockR2(): {
  bucket: R2Bucket;
  store: Map<string, { bytes: Uint8Array; httpMetadata?: R2HTTPMetadata; customMetadata?: Record<string, string> }>;
} {
  const store = new Map<
    string,
    { bytes: Uint8Array; httpMetadata?: R2HTTPMetadata; customMetadata?: Record<string, string> }
  >();

  const bucket = {
    async put(key: string, value: string | ArrayBuffer | ArrayBufferView | ReadableStream, options?: R2PutOptions) {
      let bytes: Uint8Array;
      if (typeof value === 'string') {
        bytes = new TextEncoder().encode(value);
      } else if (value instanceof Uint8Array) {
        bytes = new Uint8Array(value);
      } else if (ArrayBuffer.isView(value)) {
        bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value);
      } else {
        bytes = new Uint8Array(await new Response(value).arrayBuffer());
      }
      store.set(key, {
        bytes,
        httpMetadata: options?.httpMetadata as R2HTTPMetadata | undefined,
        customMetadata: options?.customMetadata,
      });
      return { key } as R2Object;
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      const body = new ReadableStream({
        start(controller) {
          controller.enqueue(entry.bytes);
          controller.close();
        },
      });
      return {
        key,
        httpEtag: `"etag-${key}"`,
        body,
        writeHttpMetadata(headers: Headers) {
          if (entry.httpMetadata?.contentType) headers.set('Content-Type', entry.httpMetadata.contentType);
          if (entry.httpMetadata?.cacheControl) headers.set('Cache-Control', entry.httpMetadata.cacheControl);
        },
      } as unknown as R2ObjectBody;
    },
    async delete(keys: string | string[]) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) store.delete(k);
    },
  } as unknown as R2Bucket;

  return { bucket, store };
}

/** Lightweight in-memory D1Database mock supporting items CRUD & filters. */
function createMockD1(): { db: D1Database; rows: Map<string, Record<string, unknown>> } {
  const rows = new Map<string, Record<string, unknown>>();

  const columns = [
    'id', 'sha256', 'short_hash', 'item_type', 'source_kind', 'title', 'user_note', 'tweet_text',
    'ai_description', 'ocr_text', 'author', 'author_name', 'source_url', 'domain',
    'image_key', 'thumb_key', 'md_key', 'image_url', 'thumb_url', 'mime_type',
    'width', 'height', 'size_bytes', 'topics_json', 'colors_json', 'markdown_content',
    'github_path', 'github_sha', 'sb_sync_status', 'sb_sync_error', 'created_at', 'updated_at',
  ];

  const matchQuery = (row: Record<string, unknown>, sql: string, params: unknown[]) => {
    const val = (idx: number) => String(params[idx - 1] ?? '');

    if (sql.includes('WHERE sha256 = ?1')) {
      return row.sha256 === val(1);
    }
    if (sql.includes('WHERE id = ?1')) {
      return row.id === val(1);
    }
    if (sql.includes('WHERE ')) {
      const wherePart = sql.split('WHERE ')[1].split(' ORDER BY ')[0];
      const clauses = wherePart.split(' AND ');
      for (const clause of clauses) {
        const m = clause.match(/\?(\d+)/);
        if (!m) continue;
        const pVal = val(Number(m[1]));
        if (clause.startsWith('(LOWER(title) LIKE ')) {
          const clean = pVal.replace(/%/g, '');
          const haystack = [
            row.title, row.user_note, row.tweet_text, row.ai_description,
            row.ocr_text, row.author, row.domain, row.topics_json,
          ].map((x) => String(x ?? '').toLowerCase()).join(' ');
          if (!haystack.includes(clean)) return false;
        } else if (clause.startsWith('LOWER(topics_json) LIKE ')) {
          const clean = pVal.replace(/^%"|"%/g, '');
          const list = JSON.parse(String(row.topics_json ?? '[]')) as string[];
          if (!list.some((t) => t.toLowerCase() === clean)) return false;
        } else if (clause.startsWith('LOWER(colors_json) LIKE ')) {
          const clean = pVal.replace(/^%"|"%/g, '');
          const list = JSON.parse(String(row.colors_json ?? '[]')) as string[];
          if (!list.some((c) => c.toLowerCase() === clean)) return false;
        } else if (clause.startsWith('LOWER(author) LIKE ')) {
          const clean = pVal.replace(/%/g, '');
          if (!String(row.author ?? '').toLowerCase().includes(clean)) return false;
        } else if (clause.startsWith('LOWER(domain) = ')) {
          if (String(row.domain ?? '').toLowerCase() !== pVal) return false;
        } else if (clause.startsWith('item_type = ')) {
          if (row.item_type !== pVal) return false;
        } else if (clause.startsWith('source_kind = ')) {
          if (row.source_kind !== pVal) return false;
        }
      }
      return true;
    }
    return true;
  };

  const db = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          bound = args;
          return stmt;
        },
        async run() {
          if (sql.startsWith('INSERT INTO items')) {
            const record: Record<string, unknown> = {};
            columns.forEach((col, i) => {
              record[col] = bound[i];
            });
            const existing = Array.from(rows.values()).find((r) => r.sha256 === record.sha256);
            if (existing) {
              rows.set(String(existing.id), { ...existing, ...record, id: existing.id, created_at: existing.created_at });
            } else {
              rows.set(String(record.id), record);
            }
          } else if (sql.startsWith('UPDATE items SET github_sha')) {
            const id = String(bound[3]);
            const existing = rows.get(id);
            if (existing) {
              existing.github_sha = bound[0];
              existing.sb_sync_status = bound[1];
              existing.sb_sync_error = bound[2];
            }
          } else if (sql.startsWith('DELETE FROM items')) {
            rows.delete(String(bound[0]));
          }
          return { success: true };
        },
        async first<T>() {
          if (sql.includes('COUNT(*) AS total')) {
            const filtered = Array.from(rows.values()).filter((r) => matchQuery(r, sql, bound));
            return { total: filtered.length } as T;
          }
          const found = Array.from(rows.values()).find((r) => matchQuery(r, sql, bound));
          return (found ?? null) as T;
        },
        async all<T>() {
          let list = Array.from(rows.values());
          if (sql.includes('WHERE ')) {
            list = list.filter((r) => matchQuery(r, sql, bound));
          }
          list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
          return { results: list as T[] };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  return { db, rows };
}

describe('Worker API end-to-end', () => {
  it('enforces Bearer auth, deduplicates R2 & D1 on identical image, serves /media/*, patches and deletes', async () => {
    const r2 = createMockR2();
    const d1 = createMockD1();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('api.github.com') && init?.method === 'GET') {
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }
      if (url.includes('api.github.com') && init?.method === 'PUT') {
        return new Response(JSON.stringify({ content: { sha: 'gh-sha-123' } }), { status: 201 });
      }
      return new Response('{}', { status: 200 });
    });

    const env: Env = {
      MEDIA_BUCKET: r2.bucket,
      DB: d1.db,
      API_TOKEN: 'test-secret-token',
      PUBLIC_MEDIA_BASE_URL: '',
      ALLOWED_ORIGINS: '*',
      SB_MODE: 'github',
      GITHUB_TOKEN: 'fake-gh-pat',
      GITHUB_OWNER: 'example-owner',
      GITHUB_REPO: 'second-brain-demo',
      GITHUB_BRANCH: 'main',
      GITHUB_INBOX_DIR: '00-Inbox',
    };

    try {
      // 1. Unauthorized request rejected
      const unauthRes = await app.request('http://localhost/api/items', {}, env);
      expect(unauthRes.status).toBe(401);

      // 2. Upload image + thumb via multipart/form-data
      const imgBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
      const thumbBytes = new Uint8Array([82, 73, 70, 70, 5, 6, 7, 8]);
      const fd = new FormData();
      fd.append('image', new Blob([imgBytes], { type: 'image/png' }), 'tweet.png');
      fd.append('thumb', new Blob([thumbBytes], { type: 'image/webp' }), 'thumb.webp');
      fd.append('author', '@design_ref');
      fd.append('source_url', 'https://x.com/design_ref/status/999');
      fd.append('tweet_text', 'Minimalist dark dashboard inspiration');
      fd.append('user_note', 'Usar no MindVault');
      fd.append('topics', 'Referência UI, Dark Mode, Referência UI');

      const postRes = await app.request(
        'http://localhost/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer test-secret-token' },
          body: fd,
        },
        env,
      );
      expect(postRes.status).toBe(201);
      const created = (await postRes.json()) as { item: Record<string, unknown>; deduplicated: boolean };
      expect(created.deduplicated).toBe(false);
      expect(created.item.source_kind).toBe('x');
      expect(created.item.topics).toEqual(['referencia-ui', 'dark-mode']);
      expect(created.item.sb_sync_status).toBe('synced');
      expect(created.item.github_sha).toBe('gh-sha-123');
      expect(String(created.item.image_key)).toMatch(/^x\/\d{4}-\d{2}\/[0-9a-f]{16}\.png$/);
      expect(String(created.item.thumb_key)).toMatch(/^thumbs\/\d{4}-\d{2}\/[0-9a-f]{16}\.webp$/);
      expect(String(created.item.md_key)).toMatch(/^x\/\d{4}-\d{2}\/[0-9a-f]{16}\.md$/);
      expect(r2.store.size).toBe(3);
      expect(d1.rows.size).toBe(1);

      // 3. Re-upload identical image -> deduplicated without extra R2 or D1 records
      const fd2 = new FormData();
      fd2.append('image', new Blob([imgBytes], { type: 'image/png' }), 'tweet.png');
      fd2.append('user_note', 'Nota atualizada na segunda captura');
      const dupRes = await app.request(
        'http://localhost/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer test-secret-token' },
          body: fd2,
        },
        env,
      );
      expect(dupRes.status).toBe(200);
      const dupJson = (await dupRes.json()) as { item: Record<string, unknown>; deduplicated: boolean };
      expect(dupJson.deduplicated).toBe(true);
      expect(dupJson.item.id).toBe(created.item.id);
      expect(r2.store.size).toBe(3);
      expect(d1.rows.size).toBe(1);

      // 4. Fallback /media/* serves R2 asset with immutable cache-control
      const mediaRes = await app.request(String(created.item.image_url), {}, env);
      expect(mediaRes.status).toBe(200);
      expect(mediaRes.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');

      // 5. GET /api/items search & filter
      const listRes = await app.request(
        'http://localhost/api/items?q=dashboard&tag=referencia-ui',
        { headers: { Authorization: 'Bearer test-secret-token' } },
        env,
      );
      expect(listRes.status).toBe(200);
      const listJson = (await listRes.json()) as { items: Array<{ id: string }>; total: number };
      expect(listJson.total).toBe(1);

      // 6. PATCH /api/items/:id updates D1, R2 .md mirror, and GitHub
      const patchRes = await app.request(
        `http://localhost/api/items/${created.item.id}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer test-secret-token',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            user_note: 'Nota editada pela galeria',
            topics: ['Referência UI', 'Tipografia'],
          }),
        },
        env,
      );
      expect(patchRes.status).toBe(200);
      const patched = (await patchRes.json()) as { item: { user_note: string; topics: string[]; markdown_content: string } };
      expect(patched.item.user_note).toBe('Nota editada pela galeria');
      expect(patched.item.topics).toEqual(['referencia-ui', 'tipografia']);
      expect(patched.item.markdown_content).toContain('Nota editada pela galeria');

      // 7. DELETE /api/items/:id removes D1 row and R2 objects
      const delRes = await app.request(
        `http://localhost/api/items/${created.item.id}`,
        {
          method: 'DELETE',
          headers: { Authorization: 'Bearer test-secret-token' },
        },
        env,
      );
      expect(delRes.status).toBe(200);
      expect(d1.rows.size).toBe(0);
      expect(r2.store.size).toBe(0);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('rejects images larger than 10 MB with HTTP 413', async () => {
    const r2 = createMockR2();
    const d1 = createMockD1();
    const env: Env = {
      MEDIA_BUCKET: r2.bucket,
      DB: d1.db,
      API_TOKEN: 'test-secret-token',
    };

    const bigBuffer = new Uint8Array(10 * 1024 * 1024 + 1);
    const fd = new FormData();
    fd.append('image', new Blob([bigBuffer], { type: 'image/png' }), 'huge.png');

    const res = await app.request(
      'http://localhost/api/items',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer test-secret-token' },
        body: fd,
      },
      env,
    );
    expect(res.status).toBe(413);
    expect(r2.store.size).toBe(0);
  });

  it('supports SB_MODE=off (default), SB_MODE=gateway, and optional Vision enrichment', async () => {
    const r2 = createMockR2();
    const d1 = createMockD1();
    let gatewayCalled = false;
    let visionCalled = false;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === 'https://gateway.local/v1/criar_nota') {
        gatewayCalled = true;
        expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer gw-tok');
        return new Response(JSON.stringify({ ok: true }), { status: 201 });
      }
      if (url === 'https://vision.local/v1/chat/completions') {
        visionCalled = true;
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    title: 'Interface editorial limpa',
                    description: 'Layout claro com cartões espaçados.',
                    ocr_text: 'MINDVAULT STUDIO',
                    colors: ['#111827', '#F97316', '#F8FAFC'],
                    topics: ['Editorial UI', 'Tipografia'],
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    });

    try {
      // 1. Default SB_MODE=off skips external sync
      const offEnv: Env = {
        MEDIA_BUCKET: r2.bucket,
        DB: d1.db,
        API_TOKEN: 'test-secret-token',
        GITHUB_TOKEN: 'should-not-be-used-when-off',
      };
      const resOff = await app.request(
        'http://localhost/api/items',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer test-secret-token',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Nota local apenas no R2',
            user_note: 'Teste com SB_MODE=off',
          }),
        },
        offEnv,
      );
      expect(resOff.status).toBe(201);
      const offJson = (await resOff.json()) as { item: { sb_sync_status: string } };
      expect(offJson.item.sb_sync_status).toBe('skipped');
      expect(gatewayCalled).toBe(false);

      // 2. SB_MODE=gateway + Vision API enrichment
      const gwEnv: Env = {
        MEDIA_BUCKET: r2.bucket,
        DB: d1.db,
        API_TOKEN: 'test-secret-token',
        SB_MODE: 'gateway',
        SB_GATEWAY_URL: 'https://gateway.local',
        SB_GATEWAY_TOKEN: 'gw-tok',
        VISION_API_URL: 'https://vision.local/v1/chat/completions',
        VISION_API_KEY: 'vision-key',
        VISION_MODEL: 'gpt-4o-mini',
      };
      const imgBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
      const fd = new FormData();
      fd.append('image', new Blob([imgBytes], { type: 'image/jpeg' }), 'shot.jpg');
      fd.append('source_url', 'https://example.com/shot');

      const resGw = await app.request(
        'http://localhost/api/items',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer test-secret-token' },
          body: fd,
        },
        gwEnv,
      );
      expect(resGw.status).toBe(201);
      const gwJson = (await resGw.json()) as {
        item: {
          title: string;
          ai_description: string;
          ocr_text: string;
          colors: string[];
          topics: string[];
          sb_sync_status: string;
        };
      };
      expect(visionCalled).toBe(true);
      expect(gatewayCalled).toBe(true);
      expect(gwJson.item.sb_sync_status).toBe('synced');
      expect(gwJson.item.title).toBe('Interface editorial limpa');
      expect(gwJson.item.ocr_text).toBe('MINDVAULT STUDIO');
      expect(gwJson.item.colors).toEqual(['#111827', '#f97316', '#f8fafc']);
      expect(gwJson.item.topics).toEqual(['editorial-ui', 'tipografia']);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
