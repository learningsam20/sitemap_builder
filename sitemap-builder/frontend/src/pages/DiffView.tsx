import React, { useState, useEffect } from 'react';
import { useStore } from '../store';
import { api } from '../api/client';
import { SiteMapDiff } from '../types';
import { GitCompare, Download, Loader, ArrowRight } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';

export const DiffView: React.FC = () => {
  const crawls = useStore(s => s.crawls);
  const [crawlIdA, setCrawlIdA] = useState('');
  const [crawlIdB, setCrawlIdB] = useState('');
  
  const [diff, setDiff] = useState<SiteMapDiff | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (crawls.length >= 2 && !crawlIdA && !crawlIdB) {
      setCrawlIdA(crawls[1].crawlId);
      setCrawlIdB(crawls[0].crawlId);
    }
  }, [crawls, crawlIdA, crawlIdB]);

  const handleCompare = async () => {
    if (!crawlIdA || !crawlIdB) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDiff(crawlIdA, crawlIdB);
      setDiff(data);
    } catch (e: any) {
      setError(e.message || 'Failed to compute diff');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!diff) return;
    const blob = new Blob([JSON.stringify(diff, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sitemap_diff_${diff.crawlIdB.substring(0,8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (crawls.length < 2) {
    return <EmptyState icon={<GitCompare size={32} />} title="Not enough crawls" description="You need at least two completed crawls to compute a diff." />;
  }

  return (
    <div className="compare-container">
      <div className="compare-controls">
        <div style={{ display: 'flex', alignItems: 'center', flex: 1, gap: 'var(--space-4)' }}>
          <div className="compare-select-group">
            <label className="compare-label">Base Snapshot (Older)</label>
            <select value={crawlIdA} onChange={e => setCrawlIdA(e.target.value)} className="compare-select">
              <option value="">Select crawl...</option>
              {crawls.map(c => <option key={c.crawlId} value={c.crawlId}>{c.seedUrl} ({new Date(c.startedAt).toLocaleString()})</option>)}
            </select>
          </div>
          
          <ArrowRight size={20} className="compare-arrow" />
          
          <div className="compare-select-group">
            <label className="compare-label">Target Snapshot (Newer)</label>
            <select value={crawlIdB} onChange={e => setCrawlIdB(e.target.value)} className="compare-select">
              <option value="">Select crawl...</option>
              {crawls.map(c => <option key={c.crawlId} value={c.crawlId}>{c.seedUrl} ({new Date(c.startedAt).toLocaleString()})</option>)}
            </select>
          </div>
        </div>
        
        <div className="compare-actions">
          <button 
            onClick={handleCompare} 
            disabled={!crawlIdA || !crawlIdB || crawlIdA === crawlIdB || loading}
            className="btn-primary"
          >
            {loading ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <GitCompare size={16} />}
            Compare
          </button>
        </div>
      </div>

      {error && <div className="compare-error">{error}</div>}

      {!diff && !loading && !error && (
        <div className="compare-empty">
          <div>
            <GitCompare size={64} className="compare-empty-icon" />
            <p>Select two snapshots and click Compare to see structural UI changes.</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="compare-empty">
          <div>
            <Loader size={48} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-purple)' }} className="compare-empty-icon" />
            <p style={{ marginTop: 'var(--space-4)' }}>Computing structural DOM diff...</p>
          </div>
        </div>
      )}

      {diff && !loading && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-6)' }}>
            <div style={{ display: 'flex', gap: 'var(--space-6)' }}>
              <div style={{ textAlign: 'center' }}><div style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 700, color: 'var(--color-green)' }}>+{diff.summary.pagesAdded}</div><div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pages Added</div></div>
              <div style={{ textAlign: 'center' }}><div style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 700, color: 'var(--color-red)' }}>-{diff.summary.pagesRemoved}</div><div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pages Removed</div></div>
              <div style={{ textAlign: 'center' }}><div style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 700, color: 'var(--color-gold)' }}>~{diff.summary.pagesChanged}</div><div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Pages Changed</div></div>
              <div style={{ width: '1px', background: 'var(--color-border)', margin: '0 var(--space-2)' }}></div>
              <div style={{ textAlign: 'center' }}><div style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 700, color: 'var(--color-green)' }}>+{diff.summary.controlsAdded}</div><div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Controls Added</div></div>
              <div style={{ textAlign: 'center' }}><div style={{ fontSize: 'var(--font-size-2xl)', fontWeight: 700, color: 'var(--color-red)' }}>-{diff.summary.controlsRemoved}</div><div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Controls Removed</div></div>
            </div>
            
            <button onClick={handleDownload} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', padding: 'var(--space-2) var(--space-4)', background: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', cursor: 'pointer' }}>
              <Download size={16} /> Export JSON
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-6)', flex: 1, minHeight: 0 }}>
            {/* REMOVED COLUMN */}
            <div style={{ background: 'var(--color-card)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ background: 'var(--color-red-dim)', borderBottom: '1px solid rgba(239, 68, 68, 0.3)', padding: 'var(--space-3)', fontWeight: 500, color: 'var(--color-red)' }}>Removed</div>
              <div style={{ padding: 'var(--space-4)', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {diff.pageDiffs.filter((p: any) => p.type === 'removed').map((p: any, i: any) => (
                  <div key={i} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-3)' }}>
                    <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{p.url}</div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-1)' }}>{p.controlDiffs.length} controls lost</div>
                  </div>
                ))}
              </div>
            </div>

            {/* CHANGED COLUMN */}
            <div style={{ background: 'var(--color-card)', border: '1px solid rgba(217, 119, 6, 0.3)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ background: 'var(--color-gold-dim)', borderBottom: '1px solid rgba(217, 119, 6, 0.3)', padding: 'var(--space-3)', fontWeight: 500, color: 'var(--color-gold)' }}>Changed</div>
              <div style={{ padding: 'var(--space-4)', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {diff.pageDiffs.filter((p: any) => p.type === 'changed').map((p: any, i: any) => (
                  <div key={i} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-3)' }}>
                    <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500, color: 'var(--color-gold)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', marginBottom: 'var(--space-2)' }}>{p.url}</div>
                    {p.changedFields.length > 0 && <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginBottom: 'var(--space-2)' }}>Fields: {p.changedFields.join(', ')}</div>}
                    
                    {p.controlDiffs.length > 0 && (
                      <div style={{ marginTop: 'var(--space-3)', borderTop: '1px solid var(--color-border)', paddingTop: 'var(--space-2)' }}>
                        <div style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 'var(--space-2)' }}>Control Changes:</div>
                        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                          {p.controlDiffs.map((c: any, j: any) => (
                            <li key={j} style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(0,0,0,0.1)', padding: 'var(--space-2)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}>
                              <span style={{ fontFamily: 'monospace', fontSize: 'var(--font-size-xs)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', color: c.type === 'added' ? 'var(--color-green)' : c.type === 'removed' ? 'var(--color-red)' : 'var(--color-gold)' }}>
                                {c.type === 'added' ? '+' : c.type === 'removed' ? '-' : '~'} {c.selector}
                              </span>
                              {c.type === 'changed' && <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Changed: {c.changedFields.join(', ')}</span>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* ADDED COLUMN */}
            <div style={{ background: 'var(--color-card)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 'var(--radius-lg)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ background: 'var(--color-green-dim)', borderBottom: '1px solid rgba(16, 185, 129, 0.3)', padding: 'var(--space-3)', fontWeight: 500, color: 'var(--color-green)' }}>Added</div>
              <div style={{ padding: 'var(--space-4)', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {diff.pageDiffs.filter((p: any) => p.type === 'added').map((p: any, i: any) => (
                  <div key={i} style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-3)' }}>
                    <div style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{p.url}</div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-1)' }}>{p.controlDiffs.length} controls found</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
