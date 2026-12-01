import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { sanitizeTopics } from '../lib/filters';

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (formData: FormData) => Promise<void>;
}

export function QuickAddModal({ open, onClose, onSubmit }: QuickAddModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [note, setNote] = useState('');
  const [tags, setTags] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file && !sourceUrl.trim() && !note.trim() && !title.trim()) {
      setError('Envie uma imagem, link ou nota.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const fd = new FormData();
      if (file) fd.append('image', file);
      if (title.trim()) fd.append('title', title.trim());
      if (sourceUrl.trim()) fd.append('source_url', sourceUrl.trim());
      if (note.trim()) fd.append('user_note', note.trim());
      fd.append('topics', JSON.stringify(sanitizeTopics(tags, 5)));
      await onSubmit(fd);
      setFile(null);
      setTitle('');
      setSourceUrl('');
      setNote('');
      setTags('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mv-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="mv-small-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mv-modal-head">
          <h2>Salvar novo item</h2>
          <button type="button" className="mv-icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <form className="mv-edit-form" onSubmit={handleSubmit}>
          <label className="mv-dropzone">
            <Upload size={20} />
            <span>{file ? file.name : 'Escolher imagem (PNG, JPG, WebP)'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <label className="mv-field">
            <span>Título</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título curto e específico"
            />
          </label>

          <label className="mv-field">
            <span>URL da fonte (opcional)</span>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
            />
          </label>

          <label className="mv-field">
            <span>Nota</span>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contexto ou referência..."
            />
          </label>

          <label className="mv-field">
            <span>Tags (até 5)</span>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="Referência UI, Dark Mode"
            />
          </label>

          {error && <div className="mv-error-box">{error}</div>}

          <button type="submit" className="mv-btn mv-btn-primary" disabled={submitting}>
            {submitting ? 'Enviando...' : 'Salvar no MindVault'}
          </button>
        </form>
      </div>
    </div>
  );
}
