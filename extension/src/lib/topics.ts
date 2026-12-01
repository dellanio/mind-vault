export function sanitizeTopic(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function sanitizeTopics(input: string[] | string, maxItems = 5): string[] {
  const list = Array.isArray(input)
    ? input
    : input
        .split(/[,\n;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const clean = sanitizeTopic(item);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}
