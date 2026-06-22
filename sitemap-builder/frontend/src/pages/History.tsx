import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { formatDistanceToNow } from 'date-fns';
import { Trash2, RefreshCw, Play, Plus, XCircle, Terminal, Activity } from 'lucide-react';
import { CrawlProgress } from '../components/CrawlProgress';
import { EmptyState } from '../components/EmptyState';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import NewCrawlModal from '../components/NewCrawlModal';

const calculateEta = (crawl: any) => {
  if (crawl.status !== 'running') return null;
  if (!crawl.pagesVisited || crawl.pagesVisited === 0) return 'Estimating ETA...';
  const elapsed = Date.now() - new Date(crawl.startedAt).getTime();
  const timePerItem = elapsed / crawl.pagesVisited;
  const remaining = (crawl.maxPages || 100) - crawl.pagesVisited;
  if (remaining <= 0) return 'Almost done...';
  
  const etaSecs = Math.round((remaining * timePerItem) / 1000);
  if (etaSecs < 60) return `${etaSecs}s remaining`;
  return `${Math.floor(etaSecs / 60)}m ${etaSecs % 60}s remaining`;
};

export const History: React.FC = () => {
  const crawls = useStore(s => s.crawls);
  const isLoading = useStore(s => s.isLoading);
  const selectCrawl = useStore(s => s.selectCrawl);
  const deleteCrawlStore = useStore(s => s.deleteCrawl);
  const navigate = useNavigate();
  const [showNewModal, setShowNewModal] = useState(false);
  const [logsModal, setLogsModal] = useState<{ open: boolean; crawlId: string | null; logs: string[] }>({ open: false, crawlId: null, logs: [] });
  const [trackModal, setTrackModal] = useState<{ open: boolean; crawl: any | null }>({ open: false, crawl: null });

  useEffect(() => {
    useStore.getState().loadCrawls();
  }, []);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to delete this crawl?')) {
      await api.deleteCrawl(id);
      deleteCrawlStore(id);
    }
  };

  // We are omitting the true Cancel API logic for now since the backend doesn't support an immediate abort.
  // We'll let them delete running crawls instead, which effectively removes them.
  const handleRowClick = (crawl: any) => {
    if (crawl.status === 'failed' || crawl.status === 'running') {
      // Don't navigate to graph if failed or running
      return;
    }
    selectCrawl(crawl.crawlId);
    navigate('/graph');
  };

  const showLogs = (e: React.MouseEvent, crawl: any) => {
    e.stopPropagation();
    setLogsModal({ open: true, crawlId: crawl.crawlId, logs: crawl.failedPages || [] });
  };

  if (isLoading && crawls.length === 0) {
    return (
      <div className="history-container" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading history...
      </div>
    );
  }

  return (
    <div className="history-container">
      <div className="history-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <h1 className="history-title">Manage Crawls</h1>
          <div className="history-badge">
            {crawls.length} Snapshots
          </div>
        </div>
        <button className="btn-gradient" onClick={() => setShowNewModal(true)}>
          <Plus size={16} /> New Crawl
        </button>
      </div>

      {crawls.length === 0 ? (
        <EmptyState 
          icon={<Play size={32} />}
          title="No crawls yet"
          description="Start a new crawl using the button above."
        />
      ) : (
        <div className="card">
          <table className="table">
            <thead>
              <tr>
                <th>Target</th>
                <th>Status</th>
                <th>Stats</th>
                <th>Auth / LLM</th>
                <th>Time</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {crawls.map(crawl => (
                <tr 
                  key={crawl.crawlId} 
                  onClick={() => handleRowClick(crawl)}
                  className={`interactive ${crawl.status === 'failed' ? 'opacity-80' : ''}`}
                  style={{ cursor: (crawl.status === 'failed' || crawl.status === 'running') ? 'default' : 'pointer' }}
                >
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '4px' }}>
                      {crawl.seedUrl}
                    </div>
                    <div style={{ fontFamily: 'monospace', fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)' }}>
                      {crawl.crawlId.substring(0, 8)}
                    </div>
                  </td>
                  <td>
                    <span className={`status-badge ${crawl.status}`}>
                      {crawl.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ color: 'var(--text-secondary)', marginBottom: '2px' }}>
                      {crawl.pagesVisited} pages
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)' }}>
                      {crawl.controlsExtracted} controls
                    </div>
                  </td>
                  <td>
                    <div style={{ textTransform: 'capitalize', color: 'var(--text-secondary)', marginBottom: '2px' }}>
                      {crawl.authMode}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)' }}>
                      {crawl.llmProvider}
                    </div>
                    <div style={{ color: 'var(--color-blue)', fontSize: '10px', marginTop: '4px', fontWeight: 500 }}>
                      {crawl.scanType || 'Pages and Controls'}
                    </div>
                    {crawl.useLlm !== undefined && (
                      <div style={{ color: crawl.useLlm ? 'var(--color-green)' : 'var(--text-muted)', fontSize: '10px', marginTop: '2px', fontWeight: 500 }}>
                        LLM: {crawl.useLlm ? 'ON' : 'OFF'}
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ color: 'var(--text-secondary)', marginBottom: '2px' }}>
                      {formatDistanceToNow(new Date(crawl.startedAt), { addSuffix: true })}
                    </div>
                    {crawl.completedAt && (
                      <div style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-xs)' }}>
                        Took {Math.round((new Date(crawl.completedAt).getTime() - new Date(crawl.startedAt).getTime()) / 1000)}s
                      </div>
                    )}
                    {crawl.status === 'running' && (
                      <div style={{ color: 'var(--color-purple)', fontSize: 'var(--font-size-xs)', marginTop: '4px', fontWeight: 500 }}>
                        {calculateEta(crawl)}
                      </div>
                    )}
                    {crawl.completedAt && crawl.phaseTimes && (
                      <div style={{ color: 'var(--text-muted)', fontSize: '10px', marginTop: '4px', display: 'flex', gap: '4px' }}>
                        <span title="Crawling Time">C: {Math.round(crawl.phaseTimes.crawling / 1000)}s</span> | 
                        <span title="Enrichment Time">E: {Math.round(crawl.phaseTimes.enrichment / 1000)}s</span> | 
                        <span title="Graph Builder Time">G: {Math.round(crawl.phaseTimes.graph / 1000)}s</span>
                      </div>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                      <button 
                        onClick={(e) => showLogs(e, crawl)}
                        className="action-btn"
                        title="View Logs"
                      >
                        <Terminal size={16} />
                      </button>
                      {crawl.status === 'running' && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); setTrackModal({ open: true, crawl }); }}
                          className="action-btn"
                          title="Track Progress"
                        >
                          <Activity size={16} className="text-purple-400 animate-pulse" />
                        </button>
                      )}
                      {crawl.status === 'failed' && (
                        <button 
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            useStore.getState().resumeCrawl(crawl.crawlId).then(() => {
                               setTrackModal({ open: true, crawl: { ...crawl, status: 'running' } });
                            }).catch(err => alert('Failed to resume: ' + err.message));
                          }}
                          className="action-btn"
                          title="Resume Crawl"
                        >
                          <Play size={16} color="var(--color-green)" />
                        </button>
                      )}
                      {/* Let users delete running crawls */}
                      <button 
                        onClick={(e) => handleDelete(e, crawl.crawlId)}
                        className="action-btn danger"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showNewModal && <NewCrawlModal onClose={() => setShowNewModal(false)} />}
      
      {logsModal.open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '600px', padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', boxShadow: 'var(--shadow-xl)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-primary)' }}>Execution Logs</h2>
              <button onClick={() => setLogsModal({ open: false, crawlId: null, logs: [] })} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><XCircle size={20} /></button>
            </div>
            
            <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-4)', maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {logsModal.logs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', textAlign: 'center', fontStyle: 'italic' }}>No errors or logs recorded for this run.</div>
              ) : (
                logsModal.logs.map((log, i) => (
                  <div key={i} style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)', fontFamily: 'monospace', paddingBottom: 'var(--space-2)', borderBottom: '1px solid var(--color-border-subtle)', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                    {log}
                  </div>
                ))
              )}
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
              <button onClick={() => setLogsModal({ open: false, crawlId: null, logs: [] })} className="btn-gradient">Close</button>
            </div>
          </div>
        </div>
      )}

      {trackModal.open && trackModal.crawl && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '500px', padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', boxShadow: 'var(--shadow-xl)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-primary)' }}>Live Progress Tracking</h2>
              <button onClick={() => setTrackModal({ open: false, crawl: null })} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><XCircle size={20} /></button>
            </div>
            
            <CrawlProgress crawl={crawls.find(c => c.crawlId === trackModal.crawl.crawlId) || trackModal.crawl} />
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--space-2)' }}>
              <button onClick={() => setTrackModal({ open: false, crawl: null })} className="btn-gradient">Hide Tracker</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
