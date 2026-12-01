/** Matches Second Brain sb_lint.py TOPIC_RE: kebab-case ASCII lowercase. */
export const TOPIC_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Normalizes a single topic string to ASCII lowercase kebab-case. */
export function sanitizeTopic(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Normalizes an array or comma-separated string of topics:
 * ASCII lowercase kebab-case, deduplicated preserving order, max 5 items.
 */
export function sanitizeTopics(
  input: string[] | string | undefined | null,
  maxItems = 5,
): string[] {
  if (!input) {
    return [];
  }
  const rawList = Array.isArray(input)
    ? input
    : input
        .split(/[,\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawList) {
    const clean = sanitizeTopic(String(raw ?? ''));
    if (!clean || !TOPIC_REGEX.test(clean) || seen.has(clean)) {
      continue;
    }
    seen.add(clean);
    result.push(clean);
    if (result.length >= maxItems) {
      break;
    }
  }

  return result;
}
