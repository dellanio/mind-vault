// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { extractTweetContext } from '../src/lib/x-dom';

describe('X.com tweet DOM context extraction', () => {
  it('extracts tweet URL, @author, text, and upgraded pbs.twimg.com image URL', () => {
    document.body.innerHTML = `
      <article data-testid="tweet">
        <div data-testid="User-Name">
          <a href="/design_hero"><span>Design Hero</span></a>
          <span>@design_hero</span>
          <a href="/design_hero/status/189999999999"><time datetime="2026-11-30T12:00:00Z">2h</time></a>
        </div>
        <div data-testid="tweetText">Minimalist card layout with crisp typography.</div>
        <div>
          <img src="https://pbs.twimg.com/media/AbCdEfG?format=jpg&name=900x900" />
        </div>
      </article>
    `;

    const article = document.querySelector('article[data-testid="tweet"]')!;
    const ctx = extractTweetContext(article);

    expect(ctx.source_url).toBe('https://x.com/design_hero/status/189999999999');
    expect(ctx.author).toBe('@design_hero');
    expect(ctx.author_name).toBe('Design Hero');
    expect(ctx.tweet_text).toBe('Minimalist card layout with crisp typography.');
    expect(ctx.image_url).toBe('https://pbs.twimg.com/media/AbCdEfG?format=jpg&name=orig');
    expect(ctx.image_fallbacks[1]).toContain('name=4096x4096');
  });
});
