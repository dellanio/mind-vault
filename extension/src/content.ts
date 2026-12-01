import { extractTweetContext } from './lib/x-dom';
import type { PendingCapture } from './types';

let lastContextTweet: Element | null = null;
let lastContextImgUrl = '';

document.addEventListener(
  'contextmenu',
  (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) {
      lastContextTweet = null;
      lastContextImgUrl = '';
      return;
    }
    const img =
      target.closest('img') ??
      target.parentElement?.querySelector('img[src*="pbs.twimg.com/media/"]') ??
      null;
    lastContextImgUrl = img?.getAttribute('src') ?? (img as HTMLImageElement | null)?.src ?? '';
    lastContextTweet = target.closest('article[data-testid="tweet"]');
  },
  true,
);

function buildTweetCapture(article: Element, imgUrl?: string): PendingCapture {
  const ctx = extractTweetContext(article, imgUrl);
  const effectiveImage = ctx.image_url;
  const snippet = ctx.tweet_text.split('\n')[0]?.trim().slice(0, 72) ?? '';
  const title =
    snippet ||
    (ctx.author ? `Post de ${ctx.author}` : '') ||
    document.title ||
    'Post do X';

  return {
    id: crypto.randomUUID(),
    item_type: effectiveImage ? 'image' : 'link',
    source_kind: 'x',
    title,
    source_url: ctx.source_url || window.location.href,
    image_url: effectiveImage,
    image_fallbacks: ctx.image_fallbacks,
    author: ctx.author,
    author_name: ctx.author_name,
    tweet_text: ctx.tweet_text,
    user_note: '',
    topics: [],
    captured_at: new Date().toISOString(),
  };
}

function injectMindVaultButton(article: Element): void {
  if (article.getAttribute('data-mindvault-injected') === '1') {
    return;
  }
  const actionBar = article.querySelector('[role="group"]:last-of-type') ?? article.querySelector('[role="group"]');
  if (!actionBar) {
    return;
  }

  article.setAttribute('data-mindvault-injected', '1');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mindvault-tweet-btn';
  btn.setAttribute('data-mindvault-btn', '1');
  btn.setAttribute('aria-label', 'Salvar tweet no MindVault');
  btn.title = 'Salvar no MindVault';
  btn.textContent = '🧠 MindVault';

  btn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    const capture = buildTweetCapture(article);
    // Content Script NEVER fetches pbs.twimg.com bytes or posts to Worker directly;
    // it hands off context to background.ts (Service Worker).
    chrome.runtime.sendMessage({ type: 'OPEN_TWEET_CAPTURE', capture }).catch(() => {
      // Ignore if extension context invalidated
    });
  });

  actionBar.appendChild(btn);
}

function scanTweets(root: ParentNode = document): void {
  const articles = root.querySelectorAll('article[data-testid="tweet"]');
  for (const article of articles) {
    injectMindVaultButton(article);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'GET_TWEET_CONTEXT') {
    const targetSrc = typeof message.srcUrl === 'string' ? message.srcUrl : lastContextImgUrl;
    let article = lastContextTweet;
    if (!article && targetSrc) {
      const matchingImg = Array.from(document.querySelectorAll('img')).find(
        (img) => img.src === targetSrc || img.getAttribute('src') === targetSrc,
      );
      article = matchingImg?.closest('article[data-testid="tweet"]') ?? null;
    }
    if (!article) {
      article = document.querySelector('article[data-testid="tweet"]');
    }
    if (article) {
      sendResponse({ ok: true, capture: buildTweetCapture(article, targetSrc) });
    } else {
      sendResponse({ ok: false });
    }
    return true;
  }
  return false;
});

if (document.body) {
  scanTweets();
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node instanceof HTMLElement) {
          if (node.matches('article[data-testid="tweet"]')) {
            injectMindVaultButton(node);
          } else {
            scanTweets(node);
          }
        }
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
