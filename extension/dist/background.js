// src/lib/omnibox.ts
function escapeOmniboxXml(raw) {
  return raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function formatOmniboxSuggestions(items, galleryBaseUrl) {
  return items.map((item) => {
    const title = escapeOmniboxXml(item.title || "Item salvo");
    const metaParts = [item.author, item.domain, ...item.topics.slice(0, 3)].filter(Boolean);
    const meta = metaParts.length > 0 ? ` \u2014 <dim>${escapeOmniboxXml(metaParts.join(" \xB7 "))}</dim>` : "";
    const targetUrl = galleryBaseUrl ? `${galleryBaseUrl.replace(/\/+$/, "")}/?item=${encodeURIComponent(item.id)}` : item.source_url || item.image_url || `mindvault://item/${item.id}`;
    return {
      content: targetUrl,
      description: `<match>${title}</match>${meta}`
    };
  });
}

// src/lib/storage.ts
var SETTINGS_KEY = "mindvault_settings";
var PENDING_CAPTURE_KEY = "mindvault_pending_capture";
async function getSettings() {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  const stored = result[SETTINGS_KEY] ?? {};
  return {
    apiUrl: (stored.apiUrl ?? "").trim().replace(/\/+$/, ""),
    apiToken: (stored.apiToken ?? "").trim(),
    galleryUrl: (stored.galleryUrl ?? "").trim().replace(/\/+$/, ""),
    secondBrainWebhookUrl: (stored.secondBrainWebhookUrl ?? "").trim(),
    secondBrainWebhookToken: (stored.secondBrainWebhookToken ?? "").trim()
  };
}
async function setPendingCapture(capture) {
  if (!capture) {
    await chrome.storage.local.remove(PENDING_CAPTURE_KEY);
    return;
  }
  await chrome.storage.local.set({ [PENDING_CAPTURE_KEY]: capture });
}

// src/lib/thumbnail.ts
async function createWebpThumbnail(blob, maxWidth = 400, quality = 0.82) {
  if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas === "undefined") {
    return null;
  }
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(blob);
    const origWidth = bitmap.width;
    const origHeight = bitmap.height;
    if (!origWidth || !origHeight) {
      return null;
    }
    const scale = origWidth > maxWidth ? maxWidth / origWidth : 1;
    const targetWidth = Math.max(1, Math.round(origWidth * scale));
    const targetHeight = Math.max(1, Math.round(origHeight * scale));
    const canvas = new OffscreenCanvas(targetWidth, targetHeight);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    const thumbBlob = await canvas.convertToBlob({ type: "image/webp", quality });
    return {
      thumbBlob,
      width: origWidth,
      height: origHeight
    };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

// src/lib/topics.ts
function sanitizeTopic(raw) {
  return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function sanitizeTopics(input, maxItems = 5) {
  const list = Array.isArray(input) ? input : input.split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean);
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const item of list) {
    const clean = sanitizeTopic(item);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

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

// src/background.ts
var MENU_ID = "mindvault-save-item";
function isXUrl(url) {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "x.com" || host.endsWith(".x.com") || host === "twitter.com" || host.endsWith(".twitter.com");
  } catch {
    return false;
  }
}
async function openCaptureUi(windowId) {
  try {
    if (chrome.sidePanel?.open && typeof windowId === "number") {
      await chrome.sidePanel.open({ windowId });
      return;
    }
  } catch {
  }
  await chrome.windows.create({
    url: chrome.runtime.getURL("sidepanel.html?mode=popup"),
    type: "popup",
    width: 440,
    height: 680
  });
}
async function publishCapture(capture) {
  await setPendingCapture(capture);
  chrome.runtime.sendMessage({ type: "CAPTURE_UPDATED", capture }).catch(() => {
  });
}
function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Salvar no MindVault",
      contexts: ["image", "selection", "link", "page"]
    });
  });
}
chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {
    });
  }
});
chrome.runtime.onStartup.addListener(() => {
  registerContextMenus();
});
async function captureActiveTab(tab) {
  const activeTab = tab ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!activeTab) return;
  const openPromise = openCaptureUi(activeTab.windowId);
  let capture = null;
  if (activeTab.id && isXUrl(activeTab.url)) {
    try {
      const resp = await chrome.tabs.sendMessage(activeTab.id, {
        type: "GET_TWEET_CONTEXT"
      });
      if (resp?.ok && resp.capture) {
        capture = resp.capture;
      }
    } catch {
    }
  }
  if (!capture) {
    capture = {
      id: crypto.randomUUID(),
      item_type: "page",
      source_kind: isXUrl(activeTab.url) ? "x" : "web",
      title: activeTab.title || activeTab.url || "P\xE1gina web",
      source_url: activeTab.url || "",
      image_url: "",
      image_fallbacks: [],
      author: "",
      author_name: "",
      tweet_text: "",
      user_note: "",
      topics: [],
      captured_at: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  await openPromise;
  await publishCapture(capture);
}
chrome.action.onClicked.addListener((tab) => {
  void captureActiveTab(tab);
});
chrome.commands.onCommand.addListener((command) => {
  if (command === "save-current-page") {
    void captureActiveTab();
  }
});
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  const openPromise = openCaptureUi(tab?.windowId);
  const pageUrl = info.pageUrl || tab?.url || "";
  const onX = isXUrl(pageUrl) || isTwitterMediaUrl(info.srcUrl ?? "");
  let tweetCapture = null;
  if (tab?.id && onX) {
    try {
      const resp = await chrome.tabs.sendMessage(tab.id, {
        type: "GET_TWEET_CONTEXT",
        srcUrl: info.srcUrl ?? ""
      });
      if (resp?.ok && resp.capture) {
        tweetCapture = resp.capture;
      }
    } catch {
    }
  }
  let capture;
  if (tweetCapture) {
    const rawImg = info.srcUrl || tweetCapture.image_url;
    capture = {
      ...tweetCapture,
      item_type: rawImg ? "image" : info.selectionText ? "note" : "link",
      image_url: rawImg ? toOriginalTwitterImageUrl(rawImg, "orig") : "",
      image_fallbacks: rawImg ? getTwitterImageFallbackUrls(rawImg) : [],
      user_note: info.selectionText?.trim() ?? tweetCapture.user_note
    };
  } else if (info.mediaType === "image" && info.srcUrl) {
    const upgraded = toOriginalTwitterImageUrl(info.srcUrl, "orig");
    capture = {
      id: crypto.randomUUID(),
      item_type: "image",
      source_kind: onX ? "x" : "web",
      title: tab?.title || "Imagem salva",
      source_url: pageUrl,
      image_url: upgraded,
      image_fallbacks: getTwitterImageFallbackUrls(info.srcUrl),
      author: "",
      author_name: "",
      tweet_text: "",
      user_note: info.selectionText?.trim() ?? "",
      topics: [],
      captured_at: (/* @__PURE__ */ new Date()).toISOString()
    };
  } else if (info.selectionText?.trim()) {
    capture = {
      id: crypto.randomUUID(),
      item_type: "note",
      source_kind: onX ? "x" : "web",
      title: tab?.title || info.selectionText.trim().slice(0, 72),
      source_url: pageUrl,
      image_url: "",
      image_fallbacks: [],
      author: "",
      author_name: "",
      tweet_text: "",
      user_note: info.selectionText.trim(),
      topics: [],
      captured_at: (/* @__PURE__ */ new Date()).toISOString()
    };
  } else {
    const targetUrl = info.linkUrl || pageUrl;
    capture = {
      id: crypto.randomUUID(),
      item_type: info.linkUrl ? "link" : "page",
      source_kind: isXUrl(targetUrl) ? "x" : "web",
      title: tab?.title || targetUrl || "Link salvo",
      source_url: targetUrl,
      image_url: "",
      image_fallbacks: [],
      author: "",
      author_name: "",
      tweet_text: "",
      user_note: "",
      topics: [],
      captured_at: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  await openPromise;
  await publishCapture(capture);
});
async function fetchImageWithFallbacks(candidates) {
  let lastError = "Falha ao baixar imagem";
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        method: "GET",
        credentials: "omit"
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status} em ${url}`;
        continue;
      }
      const blob = await res.blob();
      if (blob.size === 0) {
        lastError = `Imagem vazia em ${url}`;
        continue;
      }
      return { blob, usedUrl: url };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(lastError);
}
async function handleSaveItem(payload) {
  const settings = await getSettings();
  if (!settings.apiUrl || !settings.apiToken) {
    return {
      ok: false,
      error: "Configure a URL da API do Worker e o API Token nas Op\xE7\xF5es da extens\xE3o."
    };
  }
  const { capture } = payload;
  const form = new FormData();
  form.append("item_type", capture.item_type);
  form.append("source_kind", capture.source_kind);
  form.append("title", payload.title.trim() || capture.title);
  form.append("user_note", payload.user_note.trim());
  form.append("tweet_text", capture.tweet_text);
  form.append("author", capture.author);
  form.append("author_name", capture.author_name);
  form.append("source_url", capture.source_url);
  form.append("topics", JSON.stringify(sanitizeTopics(payload.topics, 5)));
  const imageCandidates = capture.image_fallbacks.length > 0 ? capture.image_fallbacks : capture.image_url ? getTwitterImageFallbackUrls(capture.image_url) : [];
  if (imageCandidates.length > 0) {
    const { blob } = await fetchImageWithFallbacks(imageCandidates);
    const ext = blob.type.split("/")[1]?.split("+")[0] || "jpg";
    form.append("image", blob, `capture.${ext}`);
    const thumb = await createWebpThumbnail(blob, 400, 0.82);
    if (thumb) {
      form.append("thumb", thumb.thumbBlob, "thumb.webp");
      form.append("width", String(thumb.width));
      form.append("height", String(thumb.height));
    }
  }
  const response = await fetch(`${settings.apiUrl}/api/items`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${settings.apiToken}`
    },
    body: form
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.item) {
    return {
      ok: false,
      error: data.error || `Erro HTTP ${response.status} ao salvar no Worker.`
    };
  }
  if (settings.secondBrainWebhookUrl) {
    const whHeaders = { "Content-Type": "application/json" };
    if (settings.secondBrainWebhookToken) {
      whHeaders.Authorization = `Bearer ${settings.secondBrainWebhookToken}`;
    }
    fetch(settings.secondBrainWebhookUrl, {
      method: "POST",
      headers: whHeaders,
      body: JSON.stringify({
        event: "extension.captured",
        item: data.item,
        markdown: data.item.markdown_content ?? "",
        image_url: data.item.image_url
      })
    }).catch(() => {
    });
  }
  return {
    ok: true,
    item: data.item,
    deduplicated: Boolean(data.deduplicated)
  };
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "OPEN_TWEET_CAPTURE" && message.capture) {
    const winId = sender.tab?.windowId;
    void (async () => {
      await openCaptureUi(winId);
      await publishCapture(message.capture);
      sendResponse({ ok: true });
    })();
    return true;
  }
  if (message?.type === "SAVE_ITEM") {
    void handleSaveItem(message.payload).then((res) => sendResponse(res)).catch(
      (err) => sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "Erro desconhecido ao salvar item."
      })
    );
    return true;
  }
  if (message?.type === "OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
    return false;
  }
  return false;
});
var omniboxTimer = null;
chrome.omnibox.onInputChanged.addListener((text, suggest) => {
  if (omniboxTimer) clearTimeout(omniboxTimer);
  const query = text.trim();
  if (!query) {
    suggest([]);
    return;
  }
  omniboxTimer = setTimeout(async () => {
    try {
      const settings = await getSettings();
      if (!settings.apiUrl || !settings.apiToken) {
        suggest([
          {
            content: "options",
            description: "MindVault: configure a URL e Token nas Op\xE7\xF5es da extens\xE3o"
          }
        ]);
        return;
      }
      const res = await fetch(
        `${settings.apiUrl}/api/items?q=${encodeURIComponent(query)}&limit=6`,
        {
          headers: { Authorization: `Bearer ${settings.apiToken}` }
        }
      );
      if (!res.ok) {
        suggest([]);
        return;
      }
      const data = await res.json();
      suggest(formatOmniboxSuggestions(data.items ?? [], settings.galleryUrl));
    } catch {
      suggest([]);
    }
  }, 180);
});
chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  if (text === "options") {
    chrome.runtime.openOptionsPage();
    return;
  }
  let targetUrl = text;
  if (!/^https?:\/\//i.test(text)) {
    const settings = await getSettings();
    if (settings.galleryUrl) {
      targetUrl = `${settings.galleryUrl}/?q=${encodeURIComponent(text)}`;
    } else {
      chrome.runtime.openOptionsPage();
      return;
    }
  }
  if (disposition === "currentTab") {
    await chrome.tabs.update({ url: targetUrl });
  } else {
    await chrome.tabs.create({ url: targetUrl });
  }
});
//# sourceMappingURL=background.js.map
