import { RotateCcw } from 'lucide-react';
import type { FacetsResponse, FilterState } from '../types';

interface FilterBarProps {
  filters: FilterState;
  facets: FacetsResponse | null;
  onChange: (next: FilterState) => void;
  onReset: () => void;
}

export function FilterBar({ filters, facets, onChange, onReset }: FilterBarProps) {
  const hasActiveFilter = Boolean(
    filters.tag ||
      filters.author ||
      filters.domain ||
      filters.color ||
      filters.type ||
      filters.source,
  );

  return (
    <section className="mv-filterbar" aria-label="Filtros da galeria">
      <div className="mv-filter-row">
        <div className="mv-pill-group">
          {(['', 'x', 'web'] as const).map((src) => (
            <button
              key={src || 'all'}
              type="button"
              className={`mv-pill ${filters.source === src ? 'active' : ''}`}
              onClick={() => onChange({ ...filters, source: src })}
            >
              {src === '' ? 'Todas fontes' : src === 'x' ? 'X.com' : 'Web'}
            </button>
          ))}
        </div>

        <select
          className="mv-select"
          value={filters.type}
          onChange={(e) => onChange({ ...filters, type: e.target.value as FilterState['type'] })}
          aria-label="Filtrar por tipo"
        >
          <option value="">Todos tipos</option>
          <option value="image">Imagens</option>
          <option value="link">Links</option>
          <option value="note">Notas</option>
          <option value="page">Páginas</option>
        </select>

        {facets && facets.authors.length > 0 && (
          <select
            className="mv-select"
            value={filters.author}
            onChange={(e) => onChange({ ...filters, author: e.target.value })}
            aria-label="Filtrar por autor"
          >
            <option value="">Todos @autores</option>
            {facets.authors.map((a) => (
              <option key={a.value} value={a.value}>
                {a.value} ({a.count})
              </option>
            ))}
          </select>
        )}

        {facets && facets.domains.length > 0 && (
          <select
            className="mv-select"
            value={filters.domain}
            onChange={(e) => onChange({ ...filters, domain: e.target.value })}
            aria-label="Filtrar por domínio"
          >
            <option value="">Todos domínios</option>
            {facets.domains.map((d) => (
              <option key={d.value} value={d.value}>
                {d.value} ({d.count})
              </option>
            ))}
          </select>
        )}

        {facets && facets.colors.length > 0 && (
          <div className="mv-swatches" role="group" aria-label="Filtrar por cor predominante">
            {facets.colors.slice(0, 12).map((c) => {
              const active = filters.color.toLowerCase() === c.value.toLowerCase();
              return (
                <button
                  key={c.value}
                  type="button"
                  className={`mv-swatch ${active ? 'active' : ''}`}
                  style={{ backgroundColor: c.value }}
                  title={`Cor ${c.value} (${c.count})`}
                  onClick={() =>
                    onChange({
                      ...filters,
                      color: active ? '' : c.value,
                    })
                  }
                />
              );
            })}
          </div>
        )}

        {hasActiveFilter && (
          <button type="button" className="mv-reset-btn" onClick={onReset}>
            <RotateCcw size={14} />
            <span>Limpar</span>
          </button>
        )}
      </div>

      {facets && facets.topics.length > 0 && (
        <div className="mv-topics-strip">
          {facets.topics.slice(0, 18).map((t) => {
            const active = filters.tag === t.value;
            return (
              <button
                key={t.value}
                type="button"
                className={`mv-topic-chip ${active ? 'active' : ''}`}
                onClick={() => onChange({ ...filters, tag: active ? '' : t.value })}
              >
                #{t.value}
                <span>{t.count}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
