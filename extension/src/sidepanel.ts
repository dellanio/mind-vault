import { getPendingCapture, getSettings } from './lib/storage';
import { sanitizeTopic, sanitizeTopics } from './lib/topics';
import type { PendingCapture, SavedItemSummary } from './types';

let currentCapture: PendingCapture | null = null;
let currentTopics: string[] = [];

const tabCapture = document.getElementById('tab-capture') as HTMLButtonElement;
const tabSearch = document.getElementById('tab-search') as HTMLButtonElement;
const panelCapture = document.getElementById('panel-capture') as HTMLElement;
const panelSearch = document.getElementById('panel-search') as HTMLElement;
const configWarning = document.getElementById('config-warning') as HTMLElement;
const emptyCapture = document.getElementById('empty-capture') as HTMLElement;
const previewWrap = document.getElementById('preview-wrap') as HTMLElement;
const previewImg = document.getElementById('preview-img') as HTMLImageElement;
const previewBadge = document.getElementById('preview-badge') as HTMLElement;
const tweetContextCard = document.getElementById('tweet-context-card') as HTMLElement;
const ctxAuthor = document.getElementById('ctx-author') as HTMLElement;
const ctxSourceBadge = document.getElementById('ctx-source-badge') as HTMLElement;
const ctxTweetText = document.getElementById('ctx-tweet-text') as HTMLElement;
const inputTitle = document.getElementById('input-title') as HTMLInputElement;
const inputNote = document.getElementById('input-note') as HTMLTextAreaElement;
const inputTag = document.getElementById('input-tag') as HTMLInputElement;
const btnAddTag = document.getElementById('btn-add-tag') as HTMLButtonElement;
const tagChips = document.getElementById('tag-chips') as HTMLElement;
const inputSourceUrl = document.getElementById('input-source-url') as HTMLInputElement;
const captureForm = document.getElementById('capture-form') as HTMLFormElement;
const btnSave = document.getElementById('btn-save') as HTMLButtonElement;
const saveStatus = document.getElementById('save-status') as HTMLElement;
const searchInput = document.getElementById('search-input') as HTMLInputElement;
const searchResults = document.getElementById('search-results') as HTMLElement;

function setStatus(message: string, kind: 'ok' | 'err' | 'none'): void {
  if (kind === 'none') {
    saveStatus.className = 'mv-status hidden';
    saveStatus.textContent = '';
    return;
  }
  saveStatus.className = `mv-status ${kind}`;
  saveStatus.textContent = message;
}

function renderChips(): void {
  tagChips.innerHTML = '';
  for (const tag of currentTopics) {
    const chip = document.createElement('span');
    chip.className = 'mv-chip';
    chip.textContent = `#${tag}`;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.textContent = '×';
    removeBtn.title = `Remover ${tag}`;
    removeBtn.addEventListener('click', () => {
      currentTopics = currentTopics.filter((t) => t !== tag);
      renderChips();
    });
    chip.appendChild(removeBtn);
    tagChips.appendChild(chip);
  }
}

function addTagFromInput(): void {
  const clean = sanitizeTopic(inputTag.value);
  inputTag.value = '';
  if (!clean) return;
  currentTopics = sanitizeTopics([...currentTopics, clean], 5);
  renderChips();
}

function applyCapture(capture: PendingCapture | null): void {
  currentCapture = capture;
  setStatus('', 'none');

  if (!capture) {
    emptyCapture.classList.remove('hidden');
    previewWrap.classList.add('hidden');
    tweetContextCard.classList.add('hidden');
    return;
  }

  emptyCapture.classList.add('hidden');

  if (capture.image_url) {
    previewImg.src = capture.image_url;
    previewBadge.textContent = capture.source_kind === 'x' ? 'X · orig' : 'IMG';
    previewWrap.classList.remove('hidden');
  } else {
    previewImg.removeAttribute('src');
    previewWrap.classList.add('hidden');
  }

  if (capture.author || capture.tweet_text) {
    ctxAuthor.textContent = capture.author_name
      ? `${capture.author_name} (${capture.author || 'X'})`
      : capture.author || 'X.com';
    ctxSourceBadge.textContent = capture.source_kind === 'x' ? 'X.com' : 'Web';
    ctxTweetText.textContent = capture.tweet_text;
    tweetContextCard.classList.remove('hidden');
  } else {
    tweetContextCard.classList.add('hidden');
  }

  inputTitle.value = capture.title;
  inputNote.value = capture.user_note;
  inputSourceUrl.value = capture.source_url;
  currentTopics = sanitizeTopics(capture.topics, 5);
  renderChips();
  inputNote.focus();
}

async function refreshConfigBanner(): Promise<void> {
  const settings = await getSettings();
  if (!settings.apiUrl || !settings.apiToken) {
    configWarning.classList.remove('hidden');
  } else {
    configWarning.classList.add('hidden');
  }
}

async function runSearch(query: string): Promise<void> {
  const settings = await getSettings();
  if (!settings.apiUrl || !settings.apiToken) {
    searchResults.innerHTML = '<div class="mv-empty">Configure a API nas Opções para buscar.</div>';
    return;
  }

  searchResults.innerHTML = '<div class="mv-empty">Buscando...</div>';
  try {
    const res = await fetch(
      `${settings.apiUrl}/api/items?q=${encodeURIComponent(query.trim())}&limit=20`,
      { headers: { Authorization: `Bearer ${settings.apiToken}` } },
    );
    if (!res.ok) {
      searchResults.innerHTML = `<div class="mv-empty">Erro ${res.status} ao buscar.</div>`;
      return;
    }
    const data = (await res.json()) as { items?: SavedItemSummary[] };
    const items = data.items ?? [];
    if (items.length === 0) {
      searchResults.innerHTML = '<div class="mv-empty">Nenhum item encontrado.</div>';
      return;
    }

    searchResults.innerHTML = '';
    for (const item of items) {
      const card = document.createElement('a');
      card.className = 'mv-result-card';
      card.href =
        settings.galleryUrl
          ? `${settings.galleryUrl}/?item=${encodeURIComponent(item.id)}`
          : item.source_url || item.image_url || '#';
      card.target = '_blank';
      card.rel = 'noreferrer';

      if (item.thumb_url || item.image_url) {
        const img = document.createElement('img');
        img.src = item.thumb_url || item.image_url;
        img.loading = 'lazy';
        img.alt = item.title;
        card.appendChild(img);
      }

      const body = document.createElement('div');
      body.className = 'mv-result-body';

      const title = document.createElement('div');
      title.className = 'mv-result-title';
      title.textContent = item.title;

      const meta = document.createElement('div');
      meta.className = 'mv-result-meta';
      meta.textContent = [item.author, item.domain, ...item.topics.map((t) => `#${t}`)]
        .filter(Boolean)
        .join(' · ');

      body.appendChild(title);
      body.appendChild(meta);
      card.appendChild(body);
      searchResults.appendChild(card);
    }
  } catch (err) {
    searchResults.innerHTML = `<div class="mv-empty">${err instanceof Error ? err.message : 'Erro de rede'}</div>`;
  }
}

tabCapture.addEventListener('click', () => {
  tabCapture.classList.add('active');
  tabSearch.classList.remove('active');
  panelCapture.classList.remove('hidden');
  panelSearch.classList.add('hidden');
});

tabSearch.addEventListener('click', () => {
  tabSearch.classList.add('active');
  tabCapture.classList.remove('active');
  panelSearch.classList.remove('hidden');
  panelCapture.classList.add('hidden');
  void runSearch(searchInput.value);
});

document.getElementById('btn-open-options')?.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});
document.getElementById('btn-go-options')?.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});
document.getElementById('btn-open-gallery')?.addEventListener('click', async () => {
  const settings = await getSettings();
  if (settings.galleryUrl) {
    await chrome.tabs.create({ url: settings.galleryUrl });
  } else {
    chrome.runtime.openOptionsPage();
  }
});

btnAddTag.addEventListener('click', addTagFromInput);
inputTag.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    addTagFromInput();
  }
});

inputNote.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    captureForm.requestSubmit();
  }
});

captureForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  addTagFromInput();

  const baseCapture: PendingCapture = currentCapture ?? {
    id: crypto.randomUUID(),
    item_type: 'note',
    source_kind: 'web',
    title: inputTitle.value.trim() || 'Nota MindVault',
    source_url: inputSourceUrl.value.trim(),
    image_url: '',
    image_fallbacks: [],
    author: '',
    author_name: '',
    tweet_text: '',
    user_note: inputNote.value.trim(),
    topics: currentTopics,
    captured_at: new Date().toISOString(),
  };

  baseCapture.source_url = inputSourceUrl.value.trim();

  btnSave.disabled = true;
  btnSave.textContent = 'Salvando...';
  setStatus('', 'none');

  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'SAVE_ITEM',
      payload: {
        capture: baseCapture,
        title: inputTitle.value.trim(),
        user_note: inputNote.value.trim(),
        topics: currentTopics,
      },
    })) as { ok: boolean; deduplicated?: boolean; error?: string; item?: SavedItemSummary };

    if (!res?.ok) {
      setStatus(res?.error || 'Falha ao salvar no Worker.', 'err');
      return;
    }

    const syncLabel =
      res.item?.sb_sync_status === 'synced'
        ? ' · Second Brain sincronizado'
        : res.item?.sb_sync_status === 'failed'
          ? ' · salvo no R2/D1 (erro no sync Second Brain)'
          : '';
    setStatus(
      `${res.deduplicated ? 'Imagem já existente atualizada' : 'Salvo no MindVault'}${syncLabel}!`,
      'ok',
    );
  } catch (err) {
    setStatus(err instanceof Error ? err.message : 'Erro ao comunicar com background.', 'err');
  } finally {
    btnSave.disabled = false;
    btnSave.textContent = 'Salvar no MindVault';
  }
});

let searchTimer: ReturnType<typeof setTimeout> | null = null;
searchInput.addEventListener('input', () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void runSearch(searchInput.value);
  }, 240);
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'CAPTURE_UPDATED' && msg.capture) {
    tabCapture.click();
    applyCapture(msg.capture as PendingCapture);
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.mindvault_settings) {
    void refreshConfigBanner();
  }
});

void (async () => {
  await refreshConfigBanner();
  const pending = await getPendingCapture();
  applyCapture(pending);
})();
