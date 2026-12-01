import { getSettings, saveSettings } from './lib/storage';

const form = document.getElementById('options-form') as HTMLFormElement;
const apiUrlEl = document.getElementById('apiUrl') as HTMLInputElement;
const apiTokenEl = document.getElementById('apiToken') as HTMLInputElement;
const galleryUrlEl = document.getElementById('galleryUrl') as HTMLInputElement;
const sbUrlEl = document.getElementById('secondBrainWebhookUrl') as HTMLInputElement;
const sbTokenEl = document.getElementById('secondBrainWebhookToken') as HTMLInputElement;
const btnTest = document.getElementById('btn-test') as HTMLButtonElement;
const statusEl = document.getElementById('opt-status') as HTMLElement;

function showStatus(msg: string, kind: 'ok' | 'err'): void {
  statusEl.className = `opt-status ${kind}`;
  statusEl.textContent = msg;
}

function readForm() {
  return {
    apiUrl: apiUrlEl.value.trim().replace(/\/+$/, ''),
    apiToken: apiTokenEl.value.trim(),
    galleryUrl: galleryUrlEl.value.trim().replace(/\/+$/, ''),
    secondBrainWebhookUrl: sbUrlEl.value.trim(),
    secondBrainWebhookToken: sbTokenEl.value.trim(),
  };
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  await saveSettings(readForm());
  showStatus('Configurações salvas em chrome.storage.local.', 'ok');
});

btnTest.addEventListener('click', async () => {
  const { apiUrl, apiToken } = readForm();
  if (!apiUrl || !apiToken) {
    showStatus('Preencha a URL do Worker e o API Token antes de testar.', 'err');
    return;
  }

  btnTest.disabled = true;
  try {
    const healthRes = await fetch(`${apiUrl}/api/health`);
    if (!healthRes.ok) {
      showStatus(`Healthcheck falhou (HTTP ${healthRes.status}).`, 'err');
      return;
    }
    const authRes = await fetch(`${apiUrl}/api/items?limit=1`, {
      headers: { Authorization: `Bearer ${apiToken}` },
    });
    if (!authRes.ok) {
      showStatus(`Token rejeitado pelo Worker (HTTP ${authRes.status}).`, 'err');
      return;
    }
    showStatus('Conexão e autenticação Bearer verificadas com sucesso!', 'ok');
  } catch (err) {
    showStatus(err instanceof Error ? err.message : 'Falha de rede ao testar Worker.', 'err');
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
