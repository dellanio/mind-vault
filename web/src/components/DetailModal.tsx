import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Save, Trash2, X } from 'lucide-react';
import { sanitizeTopics } from '../lib/filters';
import { renderMarkdownHtml } from '../lib/markdown';
import type { MindVaultItem } from '../types';

interface DetailModalProps {
  item: MindVaultItem | null;
  onClose: () => void;
  onSaveEdit: (
    id: string,
    patch: { title: string; user_note: string; topics: string[] },
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onFilterColor: (hex: string) => void;
}

export function DetailModal({
  item,
  onClose,
  onSaveEdit,
  onDelete,
  onFilterColor,
}: DetailModalProps) {
  const [tab, setTab] = useState<'rendered' | 'raw' | 'edit'>('rendered');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!item) return;
    setTitle(item.title);
    setNote(item.user_note);
    setTagsRaw(item.topics.join(', '));
    setTab('rendered');
    setError('');
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  const renderedHtml = useMemo(
    () => (item ? renderMarkdownHtml(item.markdown_content) : ''),
    [item],
  );

  const previewTopics = useMemo(() => sanitizeTopics(tagsRaw, 5), [tagsRaw]);

  if (!item) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(item.markdown_content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSaveEdit(item.id, {
        title: title.trim() || item.title,
        user_note: note,
        topics: previewTopics,
      });
      setTab('rendered');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Excluir este item permanentemente do D1 e R2?')) {
      return;
    }
    setDeleting(true);
    try {
      await onDelete(item.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir item.');
      setDeleting(false);
    }
  };

  return (
    <div className="mv-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="mv-detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mv-detail-left">
          {item.image_url ? (
            <a href={item.image_url} target="_blank" rel="noreferrer" className="mv-detail-img-wrap">
              <img src={item.image_url} alt={item.title} />
            </a>
          ) : (
            <div className="mv-detail-noimg">
              <p>{item.user_note || item.tweet_text || item.title}</p>
            </div>
          )}

          {item.colors.length > 0 && (
            <div className="mv-detail-colors">
              <span>Cores predominantes:</span>
              <div className="mv-swatches">
                {item.colors.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    className="mv-swatch-labeled"
                    onClick={() => {
                      onFilterColor(hex);
                      onClose();
                    }}
                    title={`Filtrar pela cor ${hex}`}
                  >
                    <i style={{ backgroundColor: hex }} />
                    <code>{hex}</code>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mv-detail-right">
          <div className="mv-detail-head">
            <div>
              <h2>{item.title}</h2>
              <p className="mv-detail-sub">
                {[item.author, item.domain, item.created_at.slice(0, 10)]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <button type="button" className="mv-icon-btn" onClick={onClose} aria-label="Fechar">
              <X size={18} />
            </button>
          </div>

          <div className="mv-detail-toolbar">
            <div className="mv-pill-group">
              <button
                type="button"
                className={`mv-pill ${tab === 'rendered' ? 'active' : ''}`}
                onClick={() => setTab('rendered')}
              >
                Markdown
              </button>
              <button
                type="button"
                className={`mv-pill ${tab === 'raw' ? 'active' : ''}`}
                onClick={() => setTab('raw')}
              >
                Fonte .md
              </button>
              <button
                type="button"
                className={`mv-pill ${tab === 'edit' ? 'active' : ''}`}
                onClick={() => setTab('edit')}
              >
                Editar nota/tags
              </button>
            </div>

            <div className="mv-detail-actions">
              <button type="button" className="mv-btn" onClick={handleCopy}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                <span>{copied ? 'Copiado!' : 'Copiar .md'}</span>
              </button>

              {item.source_url && (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mv-btn"
                >
                  <ExternalLink size={15} />
                  <span>Fonte</span>
                </a>
              )}

              <button
                type="button"
                className="mv-btn mv-btn-danger"
                onClick={handleDelete}
                disabled={deleting}
              >
                <Trash2 size={15} />
                <span>{deleting ? 'Excluindo...' : 'Excluir'}</span>
              </button>
            </div>
          </div>

          {error && <div className="mv-error-box">{error}</div>}

          <div className="mv-detail-body">
            {tab === 'rendered' && (
              <div
                className="mv-md-rendered"
                dangerouslySetInnerHTML={{ __html: renderedHtml }}
              />
            )}

            {tab === 'raw' && (
              <pre className="mv-md-raw">
                <code>{item.markdown_content}</code>
              </pre>
            )}

            {tab === 'edit' && (
              <form className="mv-edit-form" onSubmit={handleSave}>
                <label className="mv-field">
                  <span>Título</span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </label>

                <label className="mv-field">
                  <span>Sua nota / descrição</span>
                  <textarea
                    rows={5}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>

                <label className="mv-field">
                  <span>Tags (separadas por vírgula — máx. 5 kebab-case)</span>
                  <input
                    type="text"
                    value={tagsRaw}
                    onChange={(e) => setTagsRaw(e.target.value)}
                    placeholder="referencia-ui, dark-mode"
                  />
                </label>

                <div className="mv-preview-tags">
                  {previewTopics.map((t) => (
                    <span key={t} className="mv-tag-mini">
                      #{t}
                    </span>
                  ))}
                </div>

                <button type="submit" className="mv-btn mv-btn-primary" disabled={saving}>
                  <Save size={15} />
                  <span>{saving ? 'Salvando...' : 'Salvar alterações'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
