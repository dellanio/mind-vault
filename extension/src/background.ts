import { formatOmniboxSuggestions } from './lib/omnibox';
import { getSettings, setPendingCapture } from './lib/storage';
import { createWebpThumbnail } from './lib/thumbnail';
import { sanitizeTopics } from './lib/topics';
import { getTwitterImageFallbackUrls, isTwitterMediaUrl, toOriginalTwitterImageUrl } from './lib/twitter-media';
import type { PendingCapture, SavedItemSummary } from './types';

const MENU_ID = 'mindvault-save-item';

function isXUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com');
  } catch {
    return false;
  }
}

async function openCaptureUi(windowId?: number): Promise<void> {
  try {
    if (chrome.sidePanel?.open && typeof windowId === 'number') {
      await chrome.sidePanel.open({ windowId });
      return;
    }
  } catch {
    // Fallback to popup window if sidePanel.open is unavailable
  }
  await chrome.windows.create({
    url: chrome.runtime.getURL('sidepanel.html?mode=popup'),
    type: 'popup',
    width: 440,
    height: 680,
  });
}

async function publishCapture(capture: PendingCapture): Promise<void> {
  await setPendingCapture(capture);
  chrome.runtime.sendMessage({ type: 'CAPTURE_UPDATED', capture }).catch(() => {
    // Panel may still be mounting; it reads pending capture on load
  });
}

function registerContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Salvar no MindVault',
      contexts: ['image', 'selection', 'link', 'page'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
});

chrome.runtime.onStartup.addListener(() => {
  registerContextMenus();
});

async function captureActiveTab(tab?: chrome.tabs.Tab): Promise<void> {
  const activeTab =
    tab ??
    (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

  if (!activeTab) return;

  // Open Side Panel immediately inside user gesture window
  const openPromise = openCaptureUi(activeTab.windowId);

  let capture: PendingCapture | null = null;
  if (activeTab.id && isXUrl(activeTab.url)) {
    try {
      const resp = (await chrome.tabs.sendMessage(activeTab.id, {
        type: 'GET_TWEET_CONTEXT',
      })) as { ok?: boolean; capture?: PendingCapture } | undefined;
      if (resp?.ok && resp.capture) {
        capture = resp.capture;
      }
    } catch {
      // Fall back to generic page capture
    }
  }

  if (!capture) {
    capture = {
      id: crypto.randomUUID(),
      item_type: 'page',
      source_kind: isXUrl(activeTab.url) ? 'x' : 'web',
      title: activeTab.title || activeTab.url || 'Página web',
      source_url: activeTab.url || '',
      image_url: '',
      image_fallbacks: [],
      author: '',
      author_name: '',
      tweet_text: '',
      user_note: '',
      topics: [],
      captured_at: new Date().toISOString(),
    };
  }

  await openPromise;
  await publishCapture(capture);
}

chrome.action.onClicked.addListener((tab) => {
  void captureActiveTab(tab);
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'save-current-page') {
    void captureActiveTab();
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;

  // Open Side Panel before async calls to preserve user gesture
  const openPromise = openCaptureUi(tab?.windowId);

  const pageUrl = info.pageUrl || tab?.url || '';
  const onX = isXUrl(pageUrl) || isTwitterMediaUrl(info.srcUrl ?? '');

  let tweetCapture: PendingCapture | null = null;
  if (tab?.id && onX) {
    try {
      const resp = (await chrome.tabs.sendMessage(tab.id, {
        type: 'GET_TWEET_CONTEXT',
        srcUrl: info.srcUrl ?? '',
      })) as { ok?: boolean; capture?: PendingCapture } | undefined;
      if (resp?.ok && resp.capture) {
        tweetCapture = resp.capture;
      }
    } catch {
      // Fallback below
    }
  }

  let capture: PendingCapture;
  if (tweetCapture) {
    const rawImg = info.srcUrl || tweetCapture.image_url;
    capture = {
      ...tweetCapture,
      item_type: rawImg ? 'image' : info.selectionText ? 'note' : 'link',
      image_url: rawImg ? toOriginalTwitterImageUrl(rawImg, 'orig') : '',
      image_fallbacks: rawImg ? getTwitterImageFallbackUrls(rawImg) : [],
      user_note: info.selectionText?.trim() ?? tweetCapture.user_note,
    };
  } else if (info.mediaType === 'image' && info.srcUrl) {
    const upgraded = toOriginalTwitterImageUrl(info.srcUrl, 'orig');
    capture = {
      id: crypto.randomUUID(),
      item_type: 'image',
      source_kind: onX ? 'x' : 'web',
      title: tab?.title || 'Imagem salva',
      source_url: pageUrl,
      image_url: upgraded,
      image_fallbacks: getTwitterImageFallbackUrls(info.srcUrl),
      author: '',
      author_name: '',
      tweet_text: '',
      user_note: info.selectionText?.trim() ?? '',
      topics: [],
      captured_at: new Date().toISOString(),
    };
  } else if (info.selectionText?.trim()) {
    capture = {
      id: crypto.randomUUID(),
      item_type: 'note',
      source_kind: onX ? 'x' : 'web',
      title: tab?.title || info.selectionText.trim().slice(0, 72),
      source_url: pageUrl,
      image_url: '',
      image_fallbacks: [],
      author: '',
      author_name: '',
      tweet_text: '',
      user_note: info.selectionText.trim(),
      topics: [],
      captured_at: new Date().toISOString(),
    };
  } else {
    const targetUrl = info.linkUrl || pageUrl;
    capture = {
      id: crypto.randomUUID(),
      item_type: info.linkUrl ? 'link' : 'page',
      source_kind: isXUrl(targetUrl) ? 'x' : 'web',
      title: tab?.title || targetUrl || 'Link salvo',
      source_url: targetUrl,
      image_url: '',
      image_fallbacks: [],
      author: '',
      author_name: '',
      tweet_text: '',
      user_note: '',
      topics: [],
      captured_at: new Date().toISOString(),
    };
  }

  await openPromise;
  await publishCapture(capture);
});

/** Downloads image bytes strictly from Service Worker using fallback chain (orig -> 4096x4096 -> large -> raw). */
async function fetchImageWithFallbacks(candidates: string[]): Promise<{ blob: Blob; usedUrl: string }> {
  let lastError = 'Falha ao baixar imagem';
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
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

async function handleSaveItem(payload: {
  capture: PendingCapture;
  title: string;
  user_note: string;
  topics: string[];
}): Promise<{ ok: boolean; item?: SavedItemSummary; deduplicated?: boolean; error?: string }> {
  const settings = await getSettings();
  if (!settings.apiUrl || !settings.apiToken) {
    return {
      ok: false,
      error: 'Configure a URL da API do Worker e o API Token nas Opções da extensão.',
    };
  }

  const { capture } = payload;
  const form = new FormData();
  form.append('item_type', capture.item_type);
  form.append('source_kind', capture.source_kind);
  form.append('title', payload.title.trim() || capture.title);
  form.append('user_note', payload.user_note.trim());
  form.append('tweet_text', capture.tweet_text);
  form.append('author', capture.author);
  form.append('author_name', capture.author_name);
  form.append('source_url', capture.source_url);
  form.append('topics', JSON.stringify(sanitizeTopics(payload.topics, 5)));

  const imageCandidates =
    capture.image_fallbacks.length > 0
      ? capture.image_fallbacks
      : capture.image_url
        ? getTwitterImageFallbackUrls(capture.image_url)
        : [];

  if (imageCandidates.length > 0) {
    const { blob } = await fetchImageWithFallbacks(imageCandidates);
    const ext = blob.type.split('/')[1]?.split('+')[0] || 'jpg';
    form.append('image', blob, `capture.${ext}`);

    const thumb = await createWebpThumbnail(blob, 400, 0.82);
    if (thumb) {
      form.append('thumb', thumb.thumbBlob, 'thumb.webp');
      form.append('width', String(thumb.width));
      form.append('height', String(thumb.height));
    }
  }

  const response = await fetch(`${settings.apiUrl}/api/items`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.apiToken}`,
    },
    body: form,
  });

  const data = (await response.json().catch(() => ({}))) as {
    item?: SavedItemSummary & { markdown_content?: string };
    deduplicated?: boolean;
    error?: string;
  };

  if (!response.ok || !data.item) {
    return {
      ok: false,
      error: data.error || `Erro HTTP ${response.status} ao salvar no Worker.`,
    };
  }

  // Optional direct Second Brain webhook configured in Extension Options
  if (settings.secondBrainWebhookUrl) {
    const whHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (settings.secondBrainWebhookToken) {
      whHeaders.Authorization = `Bearer ${settings.secondBrainWebhookToken}`;
    }
    fetch(settings.secondBrainWebhookUrl, {
      method: 'POST',
      headers: whHeaders,
      body: JSON.stringify({
        event: 'extension.captured',
        item: data.item,
        markdown: data.item.markdown_content ?? '',
        image_url: data.item.image_url,
      }),
    }).catch(() => {});
  }

  return {
    ok: true,
    item: data.item,
    deduplicated: Boolean(data.deduplicated),
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'OPEN_TWEET_CAPTURE' && message.capture) {
    const winId = sender.tab?.windowId;
    void (async () => {
      await openCaptureUi(winId);
      await publishCapture(message.capture as PendingCapture);
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (message?.type === 'SAVE_ITEM') {
    void handleSaveItem(message.payload)
      .then((res) => sendResponse(res))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Erro desconhecido ao salvar item.',
        }),
      );
    return true;
  }

  if (message?.type === 'OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage();
    return false;
  }

  return false;
});

// Omnibox: "mv <termo>"
let omniboxTimer: ReturnType<typeof setTimeout> | null = null;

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
            content: 'options',
            description: 'MindVault: configure a URL e Token nas Opções da extensão',
          },
        ]);
        return;
      }
      const res = await fetch(
        `${settings.apiUrl}/api/items?q=${encodeURIComponent(query)}&limit=6`,
        {
          headers: { Authorization: `Bearer ${settings.apiToken}` },
        },
      );
      if (!res.ok) {
        suggest([]);
        return;
      }
      const data = (await res.json()) as { items?: SavedItemSummary[] };
      suggest(formatOmniboxSuggestions(data.items ?? [], settings.galleryUrl));
    } catch {
      suggest([]);
    }
  }, 180);
});

chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  if (text === 'options') {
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

  if (disposition === 'currentTab') {
    await chrome.tabs.update({ url: targetUrl });
  } else {
    await chrome.tabs.create({ url: targetUrl });
  }
});
