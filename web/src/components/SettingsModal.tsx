import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { testConnection } from '../lib/api';
import type { GalleryConfig } from '../types';

interface SettingsModalProps {
  open: boolean;
  config: GalleryConfig;
  onClose: () => void;
  onSave: (next: GalleryConfig) => void;
}

export function SettingsModal({ open, config, onClose, onSave }: SettingsModalProps) {
  const [apiUrl, setApiUrl] = useState(config.apiUrl);
  const [apiToken, setApiToken] = useState(config.apiToken);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setApiUrl(config.apiUrl);
    setApiToken(config.apiToken);
    setStatus(null);
  }, [config, open]);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      await testConnection({ apiUrl: apiUrl.trim().replace(/\/+$/, ''), apiToken: apiToken.trim() });
      setStatus({ kind: 'ok', msg: 'Conexão e Bearer Token verificados!' });
    } catch (err) {
      setStatus({
        kind: 'err',
        msg: err instanceof Error ? err.message : 'Falha na conexão.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      apiUrl: apiUrl.trim().replace(/\/+$/, ''),
      apiToken: apiToken.trim(),
    });
    onClose();
  };

  return (
    <div className="mv-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="mv-small-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mv-modal-head">
          <h2>Conectar ao MindVault Worker</h2>
          <button type="button" className="mv-icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <form className="mv-edit-form" onSubmit={handleSave}>
          <label className="mv-field">
            <span>URL da API do Worker</span>
            <input
              type="url"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://mindvault-api.seu-subdominio.workers.dev"
              required
            />
          </label>

          <label className="mv-field">
            <span>API Token (Bearer)</span>
            <input
              type="password"
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              placeholder="Token salvo em wrangler secret put API_TOKEN"
              required
            />
          </label>

          {status && (
            <div className={status.kind === 'ok' ? 'mv-ok-box' : 'mv-error-box'}>
              {status.msg}
            </div>
          )}

          <div className="mv-modal-footer">
            <button type="button" className="mv-btn" onClick={handleTest} disabled={testing}>
              {testing ? 'Testando...' : 'Testar conexão'}
            </button>
            <button type="submit" className="mv-btn mv-btn-primary">
              Salvar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
