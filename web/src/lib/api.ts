import { buildItemsQueryString } from './filters';
import type { FacetsResponse, FilterState, GalleryConfig, MindVaultItem } from '../types';

const CONFIG_STORAGE_KEY = 'mindvault_gallery_config';

export function loadGalleryConfig(): GalleryConfig {
  const envApiUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GalleryConfig>;
      return {
        apiUrl: (parsed.apiUrl ?? envApiUrl).trim().replace(/\/+$/, ''),
        apiToken: (parsed.apiToken ?? '').trim(),
      };
    }
  } catch {
    // Ignore storage read error
  }
  return {
    apiUrl: envApiUrl.trim().replace(/\/+$/, ''),
    apiToken: '',
  };
}

export function saveGalleryConfig(config: GalleryConfig): GalleryConfig {
  const clean: GalleryConfig = {
    apiUrl: config.apiUrl.trim().replace(/\/+$/, ''),
    apiToken: config.apiToken.trim(),
  };
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

async function apiFetch<T>(
  config: GalleryConfig,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!config.apiUrl || !config.apiToken) {
    throw new Error('Configure a URL do Worker e o API Token.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${config.apiToken}`);

  const res = await fetch(`${config.apiUrl}${path}`, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

export async function fetchItems(
  config: GalleryConfig,
  filters: FilterState,
  page = 1,
  limit = 60,
): Promise<{ items: MindVaultItem[]; total: number; page: number; limit: number; hasMore: boolean }> {
  const qs = buildItemsQueryString(filters, page, limit);
  return apiFetch(config, `/api/items?${qs}`);
}

export async function fetchItemById(
  config: GalleryConfig,
  id: string,
): Promise<{ item: MindVaultItem }> {
  return apiFetch(config, `/api/items/${encodeURIComponent(id)}`);
}

export async function fetchFacets(config: GalleryConfig): Promise<FacetsResponse> {
  return apiFetch(config, '/api/facets');
}

export async function createItemForm(
  config: GalleryConfig,
  formData: FormData,
): Promise<{ item: MindVaultItem; deduplicated: boolean }> {
  return apiFetch(config, '/api/items', {
    method: 'POST',
    body: formData,
  });
}

export async function patchItem(
  config: GalleryConfig,
  id: string,
  patch: { title?: string; user_note?: string; topics?: string[] },
): Promise<{ item: MindVaultItem }> {
  return apiFetch(config, `/api/items/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
}

export async function deleteItem(config: GalleryConfig, id: string): Promise<{ deleted: boolean }> {
  return apiFetch(config, `/api/items/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function testConnection(config: GalleryConfig): Promise<void> {
  const health = await fetch(`${config.apiUrl}/api/health`);
  if (!health.ok) {
    throw new Error(`Healthcheck falhou (HTTP ${health.status})`);
  }
  await apiFetch(config, '/api/items?limit=1');
}
