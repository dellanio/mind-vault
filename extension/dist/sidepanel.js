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
async function getPendingCapture() {
  const result = await chrome.storage.local.get(PENDING_CAPTURE_KEY);
  return result[PENDING_CAPTURE_KEY] ?? null;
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

// src/sidepanel.ts
var currentCapture = null;
var currentTopics = [];
var tabCapture = document.getElementById("tab-capture");
var tabSearch = document.getElementById("tab-search");
var panelCapture = document.getElementById("panel-capture");
var panelSearch = document.getElementById("panel-search");
var configWarning = document.getElementById("config-warning");
var emptyCapture = document.getElementById("empty-capture");
var previewWrap = document.getElementById("preview-wrap");
var previewImg = document.getElementById("preview-img");
var previewBadge = document.getElementById("preview-badge");
var tweetContextCard = document.getElementById("tweet-context-card");
var ctxAuthor = document.getElementById("ctx-author");
var ctxSourceBadge = document.getElementById("ctx-source-badge");
var ctxTweetText = document.getElementById("ctx-tweet-text");
var inputTitle = document.getElementById("input-title");
var inputNote = document.getElementById("input-note");
var inputTag = document.getElementById("input-tag");
var btnAddTag = document.getElementById("btn-add-tag");
var tagChips = document.getElementById("tag-chips");
var inputSourceUrl = document.getElementById("input-source-url");
var captureForm = document.getElementById("capture-form");
var btnSave = document.getElementById("btn-save");
var saveStatus = document.getElementById("save-status");
var searchInput = document.getElementById("search-input");
var searchResults = document.getElementById("search-results");
function setStatus(message, kind) {
  if (kind === "none") {
    saveStatus.className = "mv-status hidden";
    saveStatus.textContent = "";
    return;
  }
  saveStatus.className = `mv-status ${kind}`;
  saveStatus.textContent = message;
}
function renderChips() {
  tagChips.innerHTML = "";
  for (const tag of currentTopics) {
    const chip = document.createElement("span");
    chip.className = "mv-chip";
    chip.textContent = `#${tag}`;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "\xD7";
    removeBtn.title = `Remover ${tag}`;
    removeBtn.addEventListener("click", () => {
      currentTopics = currentTopics.filter((t) => t !== tag);
      renderChips();
    });
    chip.appendChild(removeBtn);
    tagChips.appendChild(chip);
  }
}
function addTagFromInput() {
  const clean = sanitizeTopic(inputTag.value);
  inputTag.value = "";
  if (!clean) return;
  currentTopics = sanitizeTopics([...currentTopics, clean], 5);
  renderChips();
}
function applyCapture(capture) {
  currentCapture = capture;
  setStatus("", "none");
  if (!capture) {
    emptyCapture.classList.remove("hidden");
    previewWrap.classList.add("hidden");
    tweetContextCard.classList.add("hidden");
    return;
  }
  emptyCapture.classList.add("hidden");
  if (capture.image_url) {
    previewImg.src = capture.image_url;
    previewBadge.textContent = capture.source_kind === "x" ? "X \xB7 orig" : "IMG";
    previewWrap.classList.remove("hidden");
  } else {
    previewImg.removeAttribute("src");
    previewWrap.classList.add("hidden");
  }
  if (capture.author || capture.tweet_text) {
    ctxAuthor.textContent = capture.author_name ? `${capture.author_name} (${capture.author || "X"})` : capture.author || "X.com";
    ctxSourceBadge.textContent = capture.source_kind === "x" ? "X.com" : "Web";
    ctxTweetText.textContent = capture.tweet_text;
    tweetContextCard.classList.remove("hidden");
  } else {
    tweetContextCard.classList.add("hidden");
  }
  inputTitle.value = capture.title;
  inputNote.value = capture.user_note;
  inputSourceUrl.value = capture.source_url;
  currentTopics = sanitizeTopics(capture.topics, 5);
  renderChips();
  inputNote.focus();
}
async function refreshConfigBanner() {
  const settings = await getSettings();
  if (!settings.apiUrl || !settings.apiToken) {
    configWarning.classList.remove("hidden");
  } else {
    configWarning.classList.add("hidden");
  }
}
async function runSearch(query) {
  const settings = await getSettings();
  if (!settings.apiUrl || !settings.apiToken) {
    searchResults.innerHTML = '<div class="mv-empty">Configure a API nas Op\xE7\xF5es para buscar.</div>';
    return;
  }
  searchResults.innerHTML = '<div class="mv-empty">Buscando...</div>';
  try {
    const res = await fetch(
      `${settings.apiUrl}/api/items?q=${encodeURIComponent(query.trim())}&limit=20`,
      { headers: { Authorization: `Bearer ${settings.apiToken}` } }
    );
    if (!res.ok) {
      searchResults.innerHTML = `<div class="mv-empty">Erro ${res.status} ao buscar.</div>`;
      return;
    }
    const data = await res.json();
    const items = data.items ?? [];
    if (items.length === 0) {
      searchResults.innerHTML = '<div class="mv-empty">Nenhum item encontrado.</div>';
      return;
    }
    searchResults.innerHTML = "";
    for (const item of items) {
      const card = document.createElement("a");
      card.className = "mv-result-card";
      card.href = settings.galleryUrl ? `${settings.galleryUrl}/?item=${encodeURIComponent(item.id)}` : item.source_url || item.image_url || "#";
      card.target = "_blank";
      card.rel = "noreferrer";
      if (item.thumb_url || item.image_url) {
        const img = document.createElement("img");
        img.src = item.thumb_url || item.image_url;
        img.loading = "lazy";
        img.alt = item.title;
        card.appendChild(img);
      }
      const body = document.createElement("div");
      body.className = "mv-result-body";
      const title = document.createElement("div");
      title.className = "mv-result-title";
      title.textContent = item.title;
      const meta = document.createElement("div");
      meta.className = "mv-result-meta";
      meta.textContent = [item.author, item.domain, ...item.topics.map((t) => `#${t}`)].filter(Boolean).join(" \xB7 ");
      body.appendChild(title);
      body.appendChild(meta);
      card.appendChild(body);
      searchResults.appendChild(card);
    }
  } catch (err) {
    searchResults.innerHTML = `<div class="mv-empty">${err instanceof Error ? err.message : "Erro de rede"}</div>`;
  }
}
tabCapture.addEventListener("click", () => {
  tabCapture.classList.add("active");
  tabSearch.classList.remove("active");
  panelCapture.classList.remove("hidden");
  panelSearch.classList.add("hidden");
});
tabSearch.addEventListener("click", () => {
  tabSearch.classList.add("active");
  tabCapture.classList.remove("active");
  panelSearch.classList.remove("hidden");
  panelCapture.classList.add("hidden");
  void runSearch(searchInput.value);
});
document.getElementById("btn-open-options")?.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});
document.getElementById("btn-go-options")?.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});
document.getElementById("btn-open-gallery")?.addEventListener("click", async () => {
  const settings = await getSettings();
  if (settings.galleryUrl) {
    await chrome.tabs.create({ url: settings.galleryUrl });
  } else {
    chrome.runtime.openOptionsPage();
  }
});
btnAddTag.addEventListener("click", addTagFromInput);
inputTag.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === ",") {
    e.preventDefault();
    addTagFromInput();
  }
});
inputNote.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    captureForm.requestSubmit();
  }
});
captureForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  addTagFromInput();
  const baseCapture = currentCapture ?? {
    id: crypto.randomUUID(),
    item_type: "note",
    source_kind: "web",
    title: inputTitle.value.trim() || "Nota MindVault",
    source_url: inputSourceUrl.value.trim(),
    image_url: "",
    image_fallbacks: [],
    author: "",
    author_name: "",
    tweet_text: "",
    user_note: inputNote.value.trim(),
    topics: currentTopics,
    captured_at: (/* @__PURE__ */ new Date()).toISOString()
  };
  baseCapture.source_url = inputSourceUrl.value.trim();
  btnSave.disabled = true;
  btnSave.textContent = "Salvando...";
  setStatus("", "none");
  try {
    const res = await chrome.runtime.sendMessage({
      type: "SAVE_ITEM",
      payload: {
        capture: baseCapture,
        title: inputTitle.value.trim(),
        user_note: inputNote.value.trim(),
        topics: currentTopics
      }
    });
    if (!res?.ok) {
      setStatus(res?.error || "Falha ao salvar no Worker.", "err");
      return;
    }
    const syncLabel = res.item?.sb_sync_status === "synced" ? " \xB7 Second Brain sincronizado" : res.item?.sb_sync_status === "failed" ? " \xB7 salvo no R2/D1 (erro no sync Second Brain)" : "";
    setStatus(
      `${res.deduplicated ? "Imagem j\xE1 existente atualizada" : "Salvo no MindVault"}${syncLabel}!`,
      "ok"
    );
  } catch (err) {
    setStatus(err instanceof Error ? err.message : "Erro ao comunicar com background.", "err");
  } finally {
    btnSave.disabled = false;
    btnSave.textContent = "Salvar no MindVault";
  }
});
var searchTimer = null;
searchInput.addEventListener("input", () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    void runSearch(searchInput.value);
  }, 240);
});
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "CAPTURE_UPDATED" && msg.capture) {
    tabCapture.click();
    applyCapture(msg.capture);
  }
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.mindvault_settings) {
    void refreshConfigBanner();
  }
});
void (async () => {
  await refreshConfigBanner();
  const pending = await getPendingCapture();
  applyCapture(pending);
})();
//# sourceMappingURL=sidepanel.js.map
