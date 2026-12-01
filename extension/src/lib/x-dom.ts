import type { TweetContext } from '../types';
import { getTwitterImageFallbackUrls, toOriginalTwitterImageUrl } from './twitter-media';

/** Extracts @handle and display name from X's [data-testid="User-Name"] element. */
export function extractAuthorFromUserName(userNameEl: Element | null): {
  author: string;
  authorName: string;
} {
  if (!userNameEl) {
    return { author: '', authorName: '' };
  }
  const text = (userNameEl.textContent ?? '').replace(/\s+/g, ' ').trim();
  const handleMatch = text.match(/@[A-Za-z0-9_]{1,30}/);
  const author = handleMatch ? handleMatch[0] : '';

  let authorName = '';
  const firstSpan = userNameEl.querySelector('a span');
  if (firstSpan?.textContent?.trim()) {
    authorName = firstSpan.textContent.trim();
  } else if (author) {
    authorName = text.split(author)[0].replace(/[·•|]+$/, '').trim();
  }

  return { author, authorName };
}

/** Extracts tweet URL, @handle, display name, text, and best-resolution media URL from an X tweet article. */
export function extractTweetContext(article: Element, clickedImgUrl?: string): TweetContext {
  // Prefer permalink containing /status/ (often wraps <time>)
  const statusLinks = Array.from(article.querySelectorAll('a[href*="/status/"]'));
  let sourceUrl = '';
  for (const link of statusLinks) {
    const href = link.getAttribute('href') ?? '';
    const match = href.match(/^(?:https?:\/\/(?:x|twitter)\.com)?(\/[^/]+\/status\/\d+)/i);
    if (match) {
      sourceUrl = `https://x.com${match[1]}`;
      // Prefer the permalink that wraps <time>
      if (link.querySelector('time')) {
        break;
      }
    }
  }

  const userNameEl = article.querySelector('[data-testid="User-Name"]');
  const { author, authorName } = extractAuthorFromUserName(userNameEl);

  const tweetTextEl = article.querySelector('[data-testid="tweetText"]');
  const tweetText = (tweetTextEl?.textContent ?? '').trim();

  let rawImageUrl = clickedImgUrl ?? '';
  if (!rawImageUrl) {
    const mediaImg = article.querySelector<HTMLImageElement>(
      'img[src*="pbs.twimg.com/media/"]',
    );
    rawImageUrl = mediaImg?.src || mediaImg?.getAttribute('src') || '';
  }

  const imageUrl = rawImageUrl ? toOriginalTwitterImageUrl(rawImageUrl, 'orig') : '';
  const imageFallbacks = rawImageUrl ? getTwitterImageFallbackUrls(rawImageUrl) : [];

  return {
    source_url: sourceUrl,
    author,
    author_name: authorName,
    tweet_text: tweetText,
    image_url: imageUrl,
    image_fallbacks: imageFallbacks,
  };
}
