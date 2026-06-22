import { useState, useRef, useCallback } from 'react';
import { X, Globe, Lock, AlertTriangle } from 'lucide-react';
import { useStore } from '../store';

interface Props {
  onClose: () => void;
}

export default function NewCrawlModal({ onClose }: Props) {
  const [url, setUrl] = useState('');
  const [authMode, setAuthMode] = useState<'none' | 'manual' | 'scripted'>('none');
  const [scanType, setScanType] = useState<'Pages Only' | 'Pages and Controls'>('Pages and Controls');
  const [useLlm, setUseLlm] = useState(true);
  const [maxDepth, setMaxDepth] = useState(3);
  const [maxPages, setMaxPages] = useState(50);
  const [urlError, setUrlError] = useState('');
  const [isStarting, setIsStarting] = useState(false);
  const startCrawl = useStore((s) => s.startCrawl);
  const overlayRef = useRef<HTMLDivElement>(null);

  function validateUrl(val: string): boolean {
    try {
      new URL(val);
      return true;
    } catch {
      return false;
    }
  }

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!validateUrl(url)) {
        setUrlError('Please enter a valid URL including http:// or https://');
        return;
      }
      setUrlError('');
      setIsStarting(true);
      try {
        await startCrawl(url, authMode, maxDepth, maxPages, scanType, useLlm);
        onClose();
      } catch (err) {
        // error shown in store / alert
      } finally {
        setIsStarting(false);
      }
    },
    [url, authMode, maxDepth, maxPages, scanType, useLlm, startCrawl, onClose],
  );

  function handleOverlayClick(e: React.MouseEvent) {
    if (e.target === overlayRef.current) onClose();
  }

  return (
    <div
      className="modal-overlay"
      ref={overlayRef}
      onClick={handleOverlayClick}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="new-crawl-title">
        {/* Header */}
        <div className="modal-header">
          <h2 className="modal-title" id="new-crawl-title">
            Start New Crawl
          </h2>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Seed URL */}
            <div className="form-group">
              <label className="form-label" htmlFor="seed-url">
                Seed URL
              </label>
              <div style={{ position: 'relative' }}>
                <Globe
                  size={14}
                  style={{
                    position: 'absolute',
                    left: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  id="seed-url"
                  type="url"
                  placeholder="https://example.com"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (urlError) setUrlError('');
                  }}
                  style={{ paddingLeft: 32 }}
                  autoFocus
                  required
                />
              </div>
              {urlError && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    color: 'var(--color-red)',
                    fontSize: 12,
                    marginTop: 4,
                  }}
                >
                  <AlertTriangle size={12} />
                  {urlError}
                </div>
              )}
            </div>

            {/* Scan Type */}
            <div className="form-group">
              <label className="form-label">Scan Type</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['Pages Only', 'Pages and Controls'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setScanType(type)}
                    style={{
                      flex: 1,
                      padding: '8px 4px',
                      borderRadius: 8,
                      border: `1px solid ${scanType === type ? 'var(--color-purple)' : 'var(--color-border)'}`,
                      background:
                        scanType === type
                          ? 'var(--color-purple-dim)'
                          : 'var(--color-surface)',
                      color:
                        scanType === type
                          ? 'var(--color-purple-light)'
                          : 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600,
                      fontFamily: 'var(--font-family)',
                      transition: 'all 0.15s',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                    }}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {/* Use LLM */}
            <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                id="use-llm"
                checked={useLlm}
                onChange={(e) => setUseLlm(e.target.checked)}
                style={{ width: 16, height: 16, cursor: 'pointer' }}
              />
              <label className="form-label" htmlFor="use-llm" style={{ margin: 0, cursor: 'pointer' }}>
                Use LLM Processing (Semantic Enrichment)
              </label>
            </div>

            {/* Auth Mode */}
            <div className="form-group">
              <label className="form-label">Authentication Mode</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['none', 'manual', 'scripted'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAuthMode(mode)}
                    style={{
                      flex: 1,
                      padding: '8px 4px',
                      borderRadius: 8,
                      border: `1px solid ${authMode === mode ? 'var(--color-purple)' : 'var(--color-border)'}`,
                      background:
                        authMode === mode
                          ? 'var(--color-purple-dim)'
                          : 'var(--color-surface)',
                      color:
                        authMode === mode
                          ? 'var(--color-purple-light)'
                          : 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 600,
                      fontFamily: 'var(--font-family)',
                      textTransform: 'capitalize',
                      transition: 'all 0.15s',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 5,
                    }}
                  >
                    {mode !== 'none' && <Lock size={11} />}
                    {mode}
                  </button>
                ))}
              </div>
              {authMode !== 'none' && (
                <div className="alert alert-info" style={{ marginTop: 8, fontSize: 12 }}>
                  {authMode === 'manual'
                    ? 'Browser will pause for you to log in manually.'
                    : 'Scripted auth will replay your recorded session.'}
                </div>
              )}
            </div>

            {/* Max Depth */}
            <div className="form-group">
              <label className="form-label">
                Max Depth: <strong style={{ color: 'var(--text-primary)' }}>{maxDepth}</strong>
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={maxDepth}
                onChange={(e) => setMaxDepth(Number(e.target.value))}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                <span>1</span><span>10</span>
              </div>
            </div>

            {/* Max Pages */}
            <div className="form-group">
              <label className="form-label">
                Max Pages: <strong style={{ color: 'var(--text-primary)' }}>{maxPages}</strong>
              </label>
              <input
                type="range"
                min={10}
                max={500}
                step={10}
                value={maxPages}
                onChange={(e) => setMaxPages(Number(e.target.value))}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                <span>10</span><span>500</span>
              </div>
            </div>

            {/* Summary */}
            <div
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                padding: '12px',
                fontSize: 12,
                color: 'var(--text-secondary)',
                lineHeight: 1.8,
              }}
            >
              <div>🔗 URL: <span style={{ color: 'var(--text-primary)' }}>{url || '—'}</span></div>
              <div>🔐 Auth: <span style={{ color: 'var(--text-primary)', textTransform: 'capitalize' }}>{authMode}</span></div>
              <div>⚡ Scan: <span style={{ color: 'var(--text-primary)' }}>{scanType}</span></div>
              <div>🧠 LLM: <span style={{ color: 'var(--text-primary)' }}>{useLlm ? 'Yes' : 'No'}</span></div>
              <div>📊 Depth: <span style={{ color: 'var(--text-primary)' }}>{maxDepth}</span> · Pages: <span style={{ color: 'var(--text-primary)' }}>{maxPages}</span></div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isStarting}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-gradient"
              disabled={isStarting || !url}
            >
              {isStarting ? (
                <>
                  <span className="spinner spinner-sm" />
                  Starting…
                </>
              ) : (
                '🚀 Start Crawl'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
