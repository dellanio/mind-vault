import { Plus, Search, Settings, Sun, Moon, X } from 'lucide-react';

interface SearchHeaderProps {
  query: string;
  onQueryChange: (q: string) => void;
  total: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenQuickAdd: () => void;
  onOpenSettings: () => void;
}

export function SearchHeader({
  query,
  onQueryChange,
  total,
  theme,
  onToggleTheme,
  onOpenQuickAdd,
  onOpenSettings,
}: SearchHeaderProps) {
  return (
    <header className="mv-topbar">
      <div className="mv-topbar-inner">
        <div className="mv-brand">
          <span className="mv-brand-mark">🧠</span>
          <div>
            <span className="mv-brand-name">MindVault</span>
            <span className="mv-brand-count">{total} itens</span>
          </div>
        </div>

        <label className="mv-search-shell">
          <Search size={17} className="mv-search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Buscar memória visual, #topic, @autor, OCR ou texto..."
            aria-label="Buscar itens salvos"
          />
          {query && (
            <button
              type="button"
              className="mv-clear-btn"
              onClick={() => onQueryChange('')}
              aria-label="Limpar busca"
            >
              <X size={15} />
            </button>
          )}
        </label>

        <div className="mv-topbar-actions">
          <button
            type="button"
            className="mv-btn mv-btn-primary"
            onClick={onOpenQuickAdd}
          >
            <Plus size={16} />
            <span>Salvar</span>
          </button>
          <button
            type="button"
            className="mv-icon-btn"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            aria-label="Alternar tema"
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <button
            type="button"
            className="mv-icon-btn"
            onClick={onOpenSettings}
            title="Configurações da API"
            aria-label="Configurações"
          >
            <Settings size={17} />
          </button>
        </div>
      </div>
    </header>
  );
}
