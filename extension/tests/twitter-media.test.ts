import { describe, expect, it } from 'vitest';
import {
  getTwitterImageFallbackUrls,
  isTwitterMediaUrl,
  toOriginalTwitterImageUrl,
} from '../src/lib/twitter-media';

describe('Twitter/X pbs.twimg.com URL resolution upgrade', () => {
  it('replaces name=small, name=medium, name=900x900, and legacy suffixes with name=orig', () => {
    expect(
      toOriginalTwitterImageUrl('https://pbs.twimg.com/media/GdXYZ123?format=jpg&name=small'),
    ).toBe('https://pbs.twimg.com/media/GdXYZ123?format=jpg&name=orig');

    expect(
      toOriginalTwitterImageUrl('https://pbs.twimg.com/media/GdXYZ123?format=png&name=medium'),
    ).toBe('https://pbs.twimg.com/media/GdXYZ123?format=png&name=orig');

    expect(
      toOriginalTwitterImageUrl('https://pbs.twimg.com/media/GdXYZ123?format=webp&name=900x900'),
    ).toBe('https://pbs.twimg.com/media/GdXYZ123?format=webp&name=orig');

    expect(
      toOriginalTwitterImageUrl('https://pbs.twimg.com/media/GdXYZ123.jpg:large'),
    ).toBe('https://pbs.twimg.com/media/GdXYZ123.jpg?name=orig');
  });

  it('builds fallback chain orig -> 4096x4096 -> large -> original without duplicates', () => {
    const chain = getTwitterImageFallbackUrls(
      'https://pbs.twimg.com/media/GdXYZ123?format=jpg&name=small',
    );
    expect(chain).toEqual([
      'https://pbs.twimg.com/media/GdXYZ123?format=jpg&name=orig',
      'https://pbs.twimg.com/media/GdXYZ123?format=jpg&name=4096x4096',
      'https://pbs.twimg.com/media/GdXYZ123?format=jpg&name=large',
      'https://pbs.twimg.com/media/GdXYZ123?format=jpg&name=small',
    ]);
  });

  it('leaves non-Twitter image URLs unchanged', () => {
    const url = 'https://images.unsplash.com/photo-123?w=800';
    expect(isTwitterMediaUrl(url)).toBe(false);
    expect(toOriginalTwitterImageUrl(url)).toBe(url);
    expect(getTwitterImageFallbackUrls(url)).toEqual([url]);
  });
});
