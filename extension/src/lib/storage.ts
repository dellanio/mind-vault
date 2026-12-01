import type { ExtensionSettings, PendingCapture } from '../types';

const SETTINGS_KEY = 'mindvault_settings';
const PENDING_CAPTURE_KEY = 'mindvault_pending_capture';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiUrl: '',
  apiToken: '',
  galleryUrl: '',
  secondBrainWebhookUrl: '',
  secondBrainWebhookToken: '',
};

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  const stored = (result[SETTINGS_KEY] ?? {}) as Partial<ExtensionSettings>;
  return {
    apiUrl: (stored.apiUrl ?? '').trim().replace(/\/+$/, ''),
    apiToken: (stored.apiToken ?? '').trim(),
    galleryUrl: (stored.galleryUrl ?? '').trim().replace(/\/+$/, ''),
    secondBrainWebhookUrl: (stored.secondBrainWebhookUrl ?? '').trim(),
    secondBrainWebhookToken: (stored.secondBrainWebhookToken ?? '').trim(),
  };
}

export async function saveSettings(settings: ExtensionSettings): Promise<ExtensionSettings> {
  const clean: ExtensionSettings = {
    apiUrl: settings.apiUrl.trim().replace(/\/+$/, ''),
    apiToken: settings.apiToken.trim(),
    galleryUrl: settings.galleryUrl.trim().replace(/\/+$/, ''),
    secondBrainWebhookUrl: settings.secondBrainWebhookUrl.trim(),
    secondBrainWebhookToken: settings.secondBrainWebhookToken.trim(),
  };
  await chrome.storage.local.set({ [SETTINGS_KEY]: clean });
  return clean;
}

export async function setPendingCapture(capture: PendingCapture | null): Promise<void> {
  if (!capture) {
    await chrome.storage.local.remove(PENDING_CAPTURE_KEY);
    return;
  }
  await chrome.storage.local.set({ [PENDING_CAPTURE_KEY]: capture });
}

export async function getPendingCapture(): Promise<PendingCapture | null> {
  const result = await chrome.storage.local.get(PENDING_CAPTURE_KEY);
  return (result[PENDING_CAPTURE_KEY] as PendingCapture | undefined) ?? null;
}
