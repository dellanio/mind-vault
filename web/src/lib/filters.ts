import type { FilterState } from '../types';

export const EMPTY_FILTERS: FilterState = {
  q: '',
  tag: '',
  author: '',
  domain: '',
  color: '',
  type: '',
  source: '',
};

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

export function normalizeHexColor(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!/^#?[0-9a-f]{3}([0-9a-f]{3})?$/.test(clean)) {
    return '';
  }
  const withHash = clean.startsWith('#') ? clean : `#${clean}`;
  if (withHash.length === 4) {
    return `#${withHash[1]}${withHash[1]}${withHash[2]}${withHash[2]}${withHash[3]}${withHash[3]}`;
  }
  return withHash;
}

export function buildItemsQueryString(filters: FilterState, page = 1, limit = 60): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.tag.trim()) params.set('tag', filters.tag.trim());
  if (filters.author.trim()) params.set('author', filters.author.trim());
  if (filters.domain.trim()) params.set('domain', filters.domain.trim());
  if (filters.color.trim()) {
    const c = normalizeHexColor(filters.color);
    if (c) params.set('color', c);
  }
  if (filters.type) params.set('type', filters.type);
  if (filters.source) params.set('source', filters.source);
  params.set('page', String(page));
  params.set('limit', String(limit));
  return params.toString();
}
