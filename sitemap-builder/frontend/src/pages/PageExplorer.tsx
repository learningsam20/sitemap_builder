import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { useSelectedCrawl } from '../hooks/useCrawls';
import { api } from '../api/client';
import { PageEntity, ControlEntity } from '../types';
import { Search, Map, ChevronRight, ChevronDown, ExternalLink } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';

export const PageExplorer: React.FC = () => {
  const crawlId = useSelectedCrawl()?.crawlId;
  const [pages, setPages] = useState<PageEntity[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [authReq, setAuthReq] = useState('');
  
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [controlsCache, setControlsCache] = useState<Record<string, ControlEntity[]>>({});
  const [controlsLoading, setControlsLoading] = useState(false);
  
  const [searchParams] = useSearchParams();
  const initialPageId = searchParams.get('pageId');

  useEffect(() => {
    if (!crawlId) return;
    const fetchPages = async () => {
      setLoading(true);
      try {
        const opts: any = {};
        if (query) opts.q = query;
        if (category) opts.category = category;
        if (authReq) opts.authRequired = authReq === 'true';
        
        const data = await api.getPages(crawlId, opts);
        setPages(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    
    const timeout = setTimeout(fetchPages, 300); // debounce
    return () => clearTimeout(timeout);
  }, [crawlId, query, category, authReq]);

  useEffect(() => {
    if (initialPageId && pages.length > 0 && expandedRow !== initialPageId) {
      if (pages.some(p => p.pageId === initialPageId)) {
        toggleRow(initialPageId);
        setTimeout(() => {
          document.getElementById(`row-${initialPageId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 200);
      }
    }
  }, [initialPageId, pages]);

  const toggleRow = async (pageId: string) => {
    if (expandedRow === pageId) {
      setExpandedRow(null);
      return;
    }
    
    setExpandedRow(pageId);
    if (!controlsCache[pageId] && crawlId) {
      setControlsLoading(true);
      try {
        const detail = await api.getPage(crawlId, pageId);
        setControlsCache(prev => ({...prev, [pageId]: detail.controls}));
      } catch (e) {
        console.error(e);
      } finally {
        setControlsLoading(false);
      }
    }
  };

  if (!crawlId) return <EmptyState icon={<Map />} title="No crawl selected" description="Go to History to select a crawl." />;

  return (
    <div className="page-explorer-container">
      <div className="explorer-header" style={{ display: 'block' }}>
        <h1 className="search-title">Page Explorer</h1>
        
        <div className="explorer-filters" style={{ marginTop: 'var(--space-4)' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} size={18} />
            <input 
              type="text" 
              placeholder="Search pages (FTS)..." 
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="explorer-filter-input"
              style={{ width: '100%' }}
            />
          </div>
          <select value={category} onChange={e => setCategory(e.target.value)} className="explorer-filter-select">
            <option value="">All Categories</option>
            <option value="dashboard">Dashboard</option>
            <option value="form">Form</option>
            <option value="list_view">List View</option>
            <option value="auth">Auth</option>
            <option value="settings">Settings</option>
          </select>
          <select value={authReq} onChange={e => setAuthReq(e.target.value)} className="explorer-filter-select">
            <option value="">All Auth States</option>
            <option value="true">Auth Required</option>
            <option value="false">Public</option>
          </select>
        </div>
      </div>

      <div className="table-container">
        {loading ? (
          <div style={{ padding: 'var(--space-8)', textAlign: 'center', color: 'var(--text-muted)' }}>Searching...</div>
        ) : (
          <div style={{ overflowY: 'auto', flex: 1 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '40px' }}></th>
                  <th>Path</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'center' }}>Depth</th>
                  <th style={{ textAlign: 'center' }}>Auth</th>
                  <th>Crawled</th>
                </tr>
              </thead>
              <tbody>
                {pages.map(page => (
                  <React.Fragment key={page.pageId}>
                    <tr 
                      id={`row-${page.pageId}`}
                      className={`main-row ${expandedRow === page.pageId ? 'expanded' : ''}`}
                      onClick={() => toggleRow(page.pageId)}
                    >
                      <td>
                        {expandedRow === page.pageId ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{page.path || '/'}</div>
                        <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', marginTop: '2px' }}>{page.title}</div>
                      </td>
                      <td>
                        {page.functionalityCategory ? (
                           <span className="badge badge-accent">
                             {page.functionalityCategory}
                           </span>
                        ) : '-'}
                      </td>
                      <td style={{ textAlign: 'center' }}>{page.depth}</td>
                      <td style={{ textAlign: 'center' }}>
                        {page.authRequired ? <span style={{ color: 'var(--color-gold)' }}>🔒</span> : <span style={{ color: 'var(--text-muted)' }}>🔓</span>}
                      </td>
                      <td>
                        {formatDistanceToNow(new Date(page.crawledAt), { addSuffix: true })}
                      </td>
                    </tr>
                    
                    {/* Expanded Controls Sub-table */}
                    {expandedRow === page.pageId && (
                      <tr>
                        <td colSpan={6} style={{ padding: 0 }}>
                          <div className="expanded-details">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-6)' }}>
                              <div>
                                <h4 style={{ fontSize: 'var(--font-size-xl)', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 'var(--space-2)' }}>Page Details</h4>
                                <a href={page.url} target="_blank" rel="noreferrer" style={{ fontSize: 'var(--font-size-sm)', display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-blue)', textDecoration: 'none' }}><ExternalLink size={14}/> {page.url}</a>
                              </div>
                            </div>
                            
                            <div className="details-card">
                              <h5 className="details-label">Functionality Summary</h5>
                              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', lineHeight: 1.6 }}>{page.functionalitySummary || 'No summary available.'}</p>
                            </div>
                            
                            <h4 style={{ fontSize: 'var(--font-size-md)', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 'var(--space-3)', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                              Interactive Controls
                              {!controlsLoading && controlsCache[page.pageId] && (
                                <span className="badge badge-accent">{controlsCache[page.pageId].length}</span>
                              )}
                            </h4>
                            
                            {controlsLoading ? (
                              <div style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--text-muted)' }}>Loading controls...</div>
                            ) : controlsCache[page.pageId]?.length > 0 ? (
                              <div className="controls-table">
                                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                  <thead>
                                    <tr>
                                      <th style={{ padding: 'var(--space-3) var(--space-4)', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', fontWeight: 600 }}>Label / Type</th>
                                      <th style={{ padding: 'var(--space-3) var(--space-4)', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', fontWeight: 600 }}>Action</th>
                                      <th style={{ padding: 'var(--space-3) var(--space-4)', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', fontWeight: 600, width: '33%' }}>Selector</th>
                                      <th style={{ padding: 'var(--space-3) var(--space-4)', fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)', fontWeight: 600 }}>Section</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {controlsCache[page.pageId].map(c => (
                                      <tr key={c.controlId}>
                                        <td style={{ padding: 'var(--space-3) var(--space-4)', verticalAlign: 'top' }}>
                                          <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginBottom: '2px' }}>{c.label || c.type}</div>
                                          <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{c.role}</div>
                                        </td>
                                        <td style={{ padding: 'var(--space-3) var(--space-4)', verticalAlign: 'top' }}>
                                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                                            <span className="badge badge-default">{c.action}</span>
                                            {c.normalizedAction && <span className="badge badge-accent">{c.normalizedAction}</span>}
                                          </div>
                                        </td>
                                        <td style={{ padding: 'var(--space-3) var(--space-4)', verticalAlign: 'top' }}>
                                          <div className="code-wrap">{c.selector}</div>
                                        </td>
                                        <td style={{ padding: 'var(--space-3) var(--space-4)', verticalAlign: 'top', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>{c.section || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--text-muted)', background: 'var(--color-card)', borderRadius: 'var(--radius-lg)' }}>No controls found on this page.</div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
