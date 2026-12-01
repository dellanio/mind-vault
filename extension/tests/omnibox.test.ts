import { describe, expect, it } from 'vitest';
import { escapeOmniboxXml, formatOmniboxSuggestions } from '../src/lib/omnibox';

describe('Omnibox formatting', () => {
  it('escapes XML characters and formats suggestion metadata', () => {
    expect(escapeOmniboxXml('UI & UX <Studio> "2026"')).toBe(
      'UI &amp; UX &lt;Studio&gt; &quot;2026&quot;',
    );

    const results = formatOmniboxSuggestions(
      [
        {
          id: 'item-1',
          title: 'Grid & Masonry',
          user_note: '',
          tweet_text: '',
          author: '@designer',
          source_url: 'https://x.com/designer/status/1',
          domain: 'x.com',
          image_url: 'https://media.example.com/x/2026-11/abc.jpg',
          thumb_url: 'https://media.example.com/thumbs/2026-11/abc.webp',
          topics: ['referencia-ui', 'masonry'],
          colors: ['#111111'],
          created_at: '2026-11-30T00:00:00Z',
          sb_sync_status: 'synced',
        },
      ],
      'https://mindvault.pages.dev',
    );

    expect(results).toEqual([
      {
        content: 'https://mindvault.pages.dev/?item=item-1',
        description: '<match>Grid &amp; Masonry</match> — <dim>@designer · x.com · referencia-ui · masonry</dim>',
      },
    ]);
  });
});
