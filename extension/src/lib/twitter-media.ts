const TWITTER_HOST_RE = /^pbs\.twimg\.com$/i;

/** Returns true if the URL points to Twitter/X media CDN. */
export function isTwitterMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return TWITTER_HOST_RE.test(parsed.hostname) && parsed.pathname.includes('/media/');
  } catch {
    return false;
  }
}

/**
 * Rewrites https://pbs.twimg.com/media/... URLs to force maximum quality (`name=orig`).
 * Handles query params (`name=small|medium|900x900|large|...`), missing `name`, and legacy `:large` suffix.
 */
export function toOriginalTwitterImageUrl(rawUrl: string, sizeName = 'orig'): string {
  if (!isTwitterMediaUrl(rawUrl)) {
    return rawUrl;
  }
  try {
    const parsed = new URL(rawUrl);
    // Strip legacy ":small" / ":large" / ":orig" suffix if present
    parsed.pathname = parsed.pathname.replace(/:(?:thumb|small|medium|large|orig)$/i, '');

    // If extension was embedded in path (e.g., .jpg) and format isn't set, leave path intact
    parsed.searchParams.set('name', sizeName);
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Returns ordered candidate URLs for resilient fetching in background.ts:
 * name=orig -> name=4096x4096 -> name=large -> original URL.
 */
export function getTwitterImageFallbackUrls(rawUrl: string): string[] {
  if (!rawUrl) {
    return [];
  }
  if (!isTwitterMediaUrl(rawUrl)) {
    return [rawUrl];
  }
  const candidates = [
    toOriginalTwitterImageUrl(rawUrl, 'orig'),
    toOriginalTwitterImageUrl(rawUrl, '4096x4096'),
    toOriginalTwitterImageUrl(rawUrl, 'large'),
    rawUrl,
  ];
  return Array.from(new Set(candidates.filter(Boolean)));
}
