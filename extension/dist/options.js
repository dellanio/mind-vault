// src/lib/storage.ts
var SETTINGS_KEY = "mindvault_settings";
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
async function saveSettings(settings) {
  const clean = {
    apiUrl: settings.apiUrl.trim().replace(/\/+$/, ""),
    apiToken: settings.apiToken.trim(),
    galleryUrl: settings.galleryUrl.trim().replace(/\/+$/, ""),
    secondBrainWebhookUrl: settings.secondBrainWebhookUrl.trim(),
    secondBrainWebhookToken: settings.secondBrainWebhookToken.trim()
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: clean });
  return clean;
}

// src/options.ts
var form = document.getElementById("options-form");
var apiUrlEl = document.getElementById("apiUrl");
var apiTokenEl = document.getElementById("apiToken");
var galleryUrlEl = document.getElementById("galleryUrl");
var sbUrlEl = document.getElementById("secondBrainWebhookUrl");
var sbTokenEl = document.getElementById("secondBrainWebhookToken");
var btnTest = document.getElementById("btn-test");
var statusEl = document.getElementById("opt-status");
function showStatus(msg, kind) {
  statusEl.className = `opt-status ${kind}`;
  statusEl.textContent = msg;
}
function readForm() {
  return {
    apiUrl: apiUrlEl.value.trim().replace(/\/+$/, ""),
    apiToken: apiTokenEl.value.trim(),
    galleryUrl: galleryUrlEl.value.trim().replace(/\/+$/, ""),
    secondBrainWebhookUrl: sbUrlEl.value.trim(),
    secondBrainWebhookToken: sbTokenEl.value.trim()
  };
}
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  await saveSettings(readForm());
  showStatus("Configura\xE7\xF5es salvas em chrome.storage.local.", "ok");
});
btnTest.addEventListener("click", async () => {
  const { apiUrl, apiToken } = readForm();
  if (!apiUrl || !apiToken) {
    showStatus("Preencha a URL do Worker e o API Token antes de testar.", "err");
    return;
  }
  btnTest.disabled = true;
  try {
    const healthRes = await fetch(`${apiUrl}/api/health`);
    if (!healthRes.ok) {
      showStatus(`Healthcheck falhou (HTTP ${healthRes.status}).`, "err");
      return;
    }
    const authRes = await fetch(`${apiUrl}/api/items?limit=1`, {
      headers: { Authorization: `Bearer ${apiToken}` }
    });
    if (!authRes.ok) {
      showStatus(`Token rejeitado pelo Worker (HTTP ${authRes.status}).`, "err");
      return;
    }
    showStatus("Conex\xE3o e autentica\xE7\xE3o Bearer verificadas com sucesso!", "ok");
  } catch (err) {
    showStatus(err instanceof Error ? err.message : "Falha de rede ao testar Worker.", "err");
  } finally {
    btnTest.disabled = false;
  }
});
void (async () => {
  const settings = await getSettings();
  apiUrlEl.value = settings.apiUrl;
  apiTokenEl.value = settings.apiToken;
  galleryUrlEl.value = settings.galleryUrl;
  sbUrlEl.value = settings.secondBrainWebhookUrl;
  sbTokenEl.value = settings.secondBrainWebhookToken;
})();
//# sourceMappingURL=options.js.map
