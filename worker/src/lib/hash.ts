const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  md: 'text/markdown; charset=utf-8',
};

/** Computes lowercase hex SHA-256 digest using Web Crypto API. */
export async function sha256Hex(input: ArrayBuffer | Uint8Array | string): Promise<string> {
  const bytes =
    typeof input === 'string'
      ? new TextEncoder().encode(input)
      : input instanceof Uint8Array
        ? input
        : new Uint8Array(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Returns the canonical 16-character hex prefix used for R2 deduplication keys. */
export function shortHash16(sha256: string): string {
  return sha256.slice(0, 16).toLowerCase();
}

/** Resolves image file extension from MIME type with URL fallback. */
export function extensionFromMime(mimeType?: string, fallbackUrl?: string): string {
  const cleanMime = (mimeType ?? '').split(';')[0].trim().toLowerCase();
  if (cleanMime && MIME_TO_EXT[cleanMime]) {
    return MIME_TO_EXT[cleanMime];
  }
  if (fallbackUrl) {
    try {
      const url = new URL(fallbackUrl);
      const format = url.searchParams.get('format')?.toLowerCase();
      if (format && EXT_TO_MIME[format]) {
        return format === 'jpeg' ? 'jpg' : format;
      }
      const match = url.pathname.match(/\.([a-zA-Z0-9]{2,5})$/);
      if (match) {
        const ext = match[1].toLowerCase();
        if (EXT_TO_MIME[ext]) {
          return ext === 'jpeg' ? 'jpg' : ext;
        }
      }
    } catch {
      // Ignore invalid fallback URL
    }
  }
  return 'jpg';
}

/** Infers Content-Type from an R2 object key. */
export function contentTypeFromKey(key: string): string {
  const match = key.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (!match) {
    return 'application/octet-stream';
  }
  return EXT_TO_MIME[match[1]] ?? 'application/octet-stream';
}
