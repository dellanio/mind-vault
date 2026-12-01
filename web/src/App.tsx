import { useCallback, useEffect, useState } from 'react';
import { DetailModal } from './components/DetailModal';
import { FilterBar } from './components/FilterBar';
import { MasonryGrid } from './components/MasonryGrid';
import { QuickAddModal } from './components/QuickAddModal';
import { SearchHeader } from './components/SearchHeader';
import { SettingsModal } from './components/SettingsModal';
import {
  createItemForm,
  deleteItem,
  fetchFacets,
  fetchItemById,
  fetchItems,
  loadGalleryConfig,
  patchItem,
  saveGalleryConfig,
} from './lib/api';
import { EMPTY_FILTERS } from './lib/filters';
import type { FacetsResponse, FilterState, GalleryConfig, MindVaultItem } from './types';

function readInitialSearchFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('q') ?? '';
}

export function App() {
  const [config, setConfig] = useState<GalleryConfig>(() => loadGalleryConfig());
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('mindvault_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...EMPTY_FILTERS,
    q: readInitialSearchFromUrl(),
  }));
  const [debouncedQ, setDebouncedQ] = useState(filters.q);
  const [items, setItems] = useState<MindVaultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [facets, setFacets] = useState<FacetsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedItem, setSelectedItem] = useState<MindVaultItem | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(
    () => !config.apiUrl || !config.apiToken,
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('mindvault_theme', theme);
  }, [theme]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(filters.q);
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [filters.q]);

  const effectiveFilters: FilterState = {
    ...filters,
    q: debouncedQ,
  };

  const loadData = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!config.apiUrl || !config.apiToken) {
        setItems([]);
        setTotal(0);
        setHasMore(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const res = await fetchItems(config, effectiveFilters, targetPage, 60);
        setItems((prev) => (append ? [...prev, ...res.items] : res.items));
        setTotal(res.total);
        setHasMore(res.hasMore);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar itens.');
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      config,
      effectiveFilters.q,
      effectiveFilters.tag,
      effectiveFilters.author,
      effectiveFilters.domain,
      effectiveFilters.color,
      effectiveFilters.type,
      effectiveFilters.source,
    ],
  );

  const loadFacets = useCallback(async () => {
    if (!config.apiUrl || !config.apiToken) {
      setFacets(null);
      return;
    }
    try {
      const f = await fetchFacets(config);
      setFacets(f);
    } catch {
      // Ignore facets load failure if items already report error
    }
  }, [config]);

  useEffect(() => {
    void loadData(1, false);
  }, [loadData]);

  useEffect(() => {
    void loadFacets();
  }, [loadFacets]);

  // Deep link support (?item=<id> from Omnibox or side panel)
  useEffect(() => {
    const itemId = new URLSearchParams(window.location.search).get('item');
    if (itemId && config.apiUrl && config.apiToken) {
      fetchItemById(config, itemId)
        .then((res) => setSelectedItem(res.item))
        .catch(() => {});
    }
  }, [config]);

  const handleFilterChange = (next: FilterState) => {
    setPage(1);
    setFilters(next);
  };

  const handleLoadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    void loadData(nextPage, true);
  };

  const handleSaveConfig = (next: GalleryConfig) => {
    const saved = saveGalleryConfig(next);
    setConfig(saved);
  };

  const handleQuickAdd = async (formData: FormData) => {
    await createItemForm(config, formData);
    setPage(1);
    await Promise.all([loadData(1, false), loadFacets()]);
  };

  const handleSaveEdit = async (
    id: string,
    patch: { title: string; user_note: string; topics: string[] },
  ) => {
    const { item } = await patchItem(config, id, patch);
    setItems((prev) => prev.map((it) => (it.id === id ? item : it)));
    setSelectedItem(item);
    void loadFacets();
  };

  const handleDelete = async (id: string) => {
    await deleteItem(config, id);
    setItems((prev) => prev.filter((it) => it.id !== id));
    setTotal((prev) => Math.max(0, prev - 1));
    void loadFacets();
  };

  const needsSetup = !config.apiUrl || !config.apiToken;

  return (
    <div className="mv-app">
      <SearchHeader
        query={filters.q}
        onQueryChange={(q) => setFilters((prev) => ({ ...prev, q }))}
        total={total}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenQuickAdd={() => setQuickAddOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mv-main">
        {needsSetup ? (
          <div className="mv-empty-state">
            <h2>Conecte seu Worker MindVault</h2>
            <p>
              Informe a URL do Cloudflare Worker e o API Token para carregar sua biblioteca visual.
            </p>
            <button
              type="button"
              className="mv-btn mv-btn-primary"
              onClick={() => setSettingsOpen(true)}
            >
              Configurar agora
            </button>
          </div>
        ) : (
          <>
            <FilterBar
              filters={filters}
              facets={facets}
              onChange={handleFilterChange}
              onReset={() => handleFilterChange(EMPTY_FILTERS)}
            />

            {error && <div className="mv-error-box mv-banner-space">{error}</div>}

            {!loading && items.length === 0 ? (
              <div className="mv-empty-state">
                <h2>Nenhum item encontrado</h2>
                <p>
                  Salve capturas pela extensão do Edge ou clique em <strong>Salvar</strong> acima.
                </p>
              </div>
            ) : (
              <MasonryGrid
                items={items}
                onSelect={setSelectedItem}
                onSelectTopic={(tag) =>
                  handleFilterChange({ ...filters, tag: filters.tag === tag ? '' : tag })
                }
                onSelectAuthor={(author) =>
                  handleFilterChange({
                    ...filters,
                    author: filters.author === author ? '' : author,
                  })
                }
              />
            )}

            {loading && <p className="mv-loading">Carregando...</p>}

            {hasMore && !loading && (
              <div className="mv-load-more">
                <button type="button" className="mv-btn" onClick={handleLoadMore}>
                  Carregar mais
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <DetailModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onSaveEdit={handleSaveEdit}
        onDelete={handleDelete}
        onFilterColor={(color) => handleFilterChange({ ...filters, color })}
      />

      <QuickAddModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onSubmit={handleQuickAdd}
      />

      <SettingsModal
        open={settingsOpen}
        config={config}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveConfig}
      />
    </div>
  );
}
