// src/lib/twitter-media.ts
var TWITTER_HOST_RE = /^pbs\.twimg\.com$/i;
function isTwitterMediaUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return TWITTER_HOST_RE.test(parsed.hostname) && parsed.pathname.includes("/media/");
  } catch {
    return false;
  }
}
function toOriginalTwitterImageUrl(rawUrl, sizeName = "orig") {
  if (!isTwitterMediaUrl(rawUrl)) {
    return rawUrl;
  }
  try {
    const parsed = new URL(rawUrl);
    parsed.pathname = parsed.pathname.replace(/:(?:thumb|small|medium|large|orig)$/i, "");
    parsed.searchParams.set("name", sizeName);
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}
function getTwitterImageFallbackUrls(rawUrl) {
  if (!rawUrl) {
    return [];
  }
  if (!isTwitterMediaUrl(rawUrl)) {
    return [rawUrl];
  }
  const candidates = [
    toOriginalTwitterImageUrl(rawUrl, "orig"),
    toOriginalTwitterImageUrl(rawUrl, "4096x4096"),
    toOriginalTwitterImageUrl(rawUrl, "large"),
    rawUrl
  ];
  return Array.from(new Set(candidates.filter(Boolean)));
}

// src/lib/x-dom.ts
function extractAuthorFromUserName(userNameEl) {
  if (!userNameEl) {
    return { author: "", authorName: "" };
  }
  const text = (userNameEl.textContent ?? "").replace(/\s+/g, " ").trim();
  const handleMatch = text.match(/@[A-Za-z0-9_]{1,30}/);
  const author = handleMatch ? handleMatch[0] : "";
  let authorName = "";
  const firstSpan = userNameEl.querySelector("a span");
  if (firstSpan?.textContent?.trim()) {
    authorName = firstSpan.textContent.trim();
  } else if (author) {
    authorName = text.split(author)[0].replace(/[·•|]+$/, "").trim();
  }
  return { author, authorName };
}
function extractTweetContext(article, clickedImgUrl) {
  const statusLinks = Array.from(article.querySelectorAll('a[href*="/status/"]'));
  let sourceUrl = "";
  for (const link of statusLinks) {
    const href = link.getAttribute("href") ?? "";
    const match = href.match(/^(?:https?:\/\/(?:x|twitter)\.com)?(\/[^/]+\/status\/\d+)/i);
    if (match) {
      sourceUrl = `https://x.com${match[1]}`;
      if (link.querySelector("time")) {
        break;
      }
    }
  }
  const userNameEl = article.querySelector('[data-testid="User-Name"]');
  const { author, authorName } = extractAuthorFromUserName(userNameEl);
  const tweetTextEl = article.querySelector('[data-testid="tweetText"]');
  const tweetText = (tweetTextEl?.textContent ?? "").trim();
  let rawImageUrl = clickedImgUrl ?? "";
  if (!rawImageUrl) {
    const mediaImg = article.querySelector(
      'img[src*="pbs.twimg.com/media/"]'
    );
    rawImageUrl = mediaImg?.src || mediaImg?.getAttribute("src") || "";
  }
  const imageUrl = rawImageUrl ? toOriginalTwitterImageUrl(rawImageUrl, "orig") : "";
  const imageFallbacks = rawImageUrl ? getTwitterImageFallbackUrls(rawImageUrl) : [];
  return {
    source_url: sourceUrl,
    author,
    author_name: authorName,
    tweet_text: tweetText,
    image_url: imageUrl,
    image_fallbacks: imageFallbacks
  };
}

// src/content.ts
var lastContextTweet = null;
var lastContextImgUrl = "";
document.addEventListener(
  "contextmenu",
  (event) => {
    const target = event.target;
    if (!target) {
      lastContextTweet = null;
      lastContextImgUrl = "";
      return;
    }
    const img = target.closest("img") ?? target.parentElement?.querySelector('img[src*="pbs.twimg.com/media/"]') ?? null;
    lastContextImgUrl = img?.getAttribute("src") ?? img?.src ?? "";
    lastContextTweet = target.closest('article[data-testid="tweet"]');
  },
  true
);
function buildTweetCapture(article, imgUrl) {
  const ctx = extractTweetContext(article, imgUrl);
  const effectiveImage = ctx.image_url;
  const snippet = ctx.tweet_text.split("\n")[0]?.trim().slice(0, 72) ?? "";
  const title = snippet || (ctx.author ? `Post de ${ctx.author}` : "") || document.title || "Post do X";
  return {
    id: crypto.randomUUID(),
    item_type: effectiveImage ? "image" : "link",
    source_kind: "x",
    title,
    source_url: ctx.source_url || window.location.href,
    image_url: effectiveImage,
    image_fallbacks: ctx.image_fallbacks,
    author: ctx.author,
    author_name: ctx.author_name,
    tweet_text: ctx.tweet_text,
    user_note: "",
    topics: [],
    captured_at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function injectMindVaultButton(article) {
  if (article.getAttribute("data-mindvault-injected") === "1") {
    return;
  }
  const actionBar = article.querySelector('[role="group"]:last-of-type') ?? article.querySelector('[role="group"]');
  if (!actionBar) {
    return;
  }
  article.setAttribute("data-mindvault-injected", "1");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "mindvault-tweet-btn";
  btn.setAttribute("data-mindvault-btn", "1");
  btn.setAttribute("aria-label", "Salvar tweet no MindVault");
  btn.title = "Salvar no MindVault";
  btn.textContent = "\u{1F9E0} MindVault";
  btn.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const capture = buildTweetCapture(article);
    chrome.runtime.sendMessage({ type: "OPEN_TWEET_CAPTURE", capture }).catch(() => {
    });
  });
  actionBar.appendChild(btn);
}
function scanTweets(root = document) {
  const articles = root.querySelectorAll('article[data-testid="tweet"]');
  for (const article of articles) {
    injectMindVaultButton(article);
  }
}
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "GET_TWEET_CONTEXT") {
    const targetSrc = typeof message.srcUrl === "string" ? message.srcUrl : lastContextImgUrl;
    let article = lastContextTweet;
    if (!article && targetSrc) {
      const matchingImg = Array.from(document.querySelectorAll("img")).find(
        (img) => img.src === targetSrc || img.getAttribute("src") === targetSrc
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
//# sourceMappingURL=content.js.map
