import type { SavedItemSummary } from '../types';

/** Escapes XML special characters required by chrome.omnibox.SuggestResult.description. */
export function escapeOmniboxXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Builds Edge/Chrome Omnibox suggestion entries from MindVault items. */
export function formatOmniboxSuggestions(
  items: SavedItemSummary[],
  galleryBaseUrl: string,
): chrome.omnibox.SuggestResult[] {
  return items.map((item) => {
    const title = escapeOmniboxXml(item.title || 'Item salvo');
    const metaParts = [item.author, item.domain, ...item.topics.slice(0, 3)].filter(Boolean);
    const meta = metaParts.length > 0 ? ` — <dim>${escapeOmniboxXml(metaParts.join(' · '))}</dim>` : '';
    const targetUrl =
      galleryBaseUrl
        ? `${galleryBaseUrl.replace(/\/+$/, '')}/?item=${encodeURIComponent(item.id)}`
        : item.source_url || item.image_url || `mindvault://item/${item.id}`;

    return {
      content: targetUrl,
      description: `<match>${title}</match>${meta}`,
    };
  });
}
