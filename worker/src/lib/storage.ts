import type { SourceKind } from '../types';

export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
export const MARKDOWN_CACHE_CONTROL = 'public, max-age=60, must-revalidate';

export interface R2KeyLayout {
  imageKey: string;
  thumbKey: string;
  mdKey: string;
}

/** Detects whether a captured item belongs to X/Twitter or the general web. */
export function detectSourceKind(sourceUrl?: string, explicitKind?: string): SourceKind {
  if (explicitKind === 'x' || explicitKind === 'web') {
    return explicitKind;
  }
  const domain = extractDomain(sourceUrl);
  if (
    domain === 'x.com' ||
    domain.endsWith('.x.com') ||
    domain === 'twitter.com' ||
    domain.endsWith('.twitter.com') ||
    domain === 'pbs.twimg.com'
  ) {
    return 'x';
  }
  return 'web';
}

/** Extracts normalized hostname without leading www. */
export function extractDomain(sourceUrl?: string): string {
  if (!sourceUrl) {
    return '';
  }
  try {
    const url = new URL(sourceUrl);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Builds deterministic R2 paths for deduplication:
 * - Image: x/YYYY-MM/<sha256_16>.<ext> or web/YYYY-MM/<sha256_16>.<ext>
 * - Thumb: thumbs/YYYY-MM/<sha256_16>.webp
 * - Mirror .md: x/YYYY-MM/<sha256_16>.md or web/YYYY-MM/<sha256_16>.md
 */
export function buildR2Keys(params: {
  sourceKind: SourceKind;
  createdAtIso: string;
  shortHash: string;
  ext?: string;
  hasImage: boolean;
}): R2KeyLayout {
  const month = /^\d{4}-\d{2}/.test(params.createdAtIso)
    ? params.createdAtIso.slice(0, 7)
    : new Date().toISOString().slice(0, 7);
  const ext = (params.ext ?? 'jpg').replace(/^\./, '').toLowerCase() || 'jpg';

  return {
    imageKey: params.hasImage ? `${params.sourceKind}/${month}/${params.shortHash}.${ext}` : '',
    thumbKey: params.hasImage ? `thumbs/${month}/${params.shortHash}.webp` : '',
    mdKey: `${params.sourceKind}/${month}/${params.shortHash}.md`,
  };
}

/** Builds a public URL using PUBLIC_MEDIA_BASE_URL when configured, or /media/* fallback. */
export function buildPublicMediaUrl(
  key: string,
  publicMediaBaseUrl: string | undefined,
  requestOrigin: string,
): string {
  if (!key) {
    return '';
  }
  const cleanKey = key.replace(/^\/+/, '');
  const base = (publicMediaBaseUrl ?? '').trim().replace(/\/+$/, '');
  if (base) {
    return `${base}/${cleanKey}`;
  }
  const origin = requestOrigin.replace(/\/+$/, '');
  return `${origin}/media/${cleanKey}`;
}
