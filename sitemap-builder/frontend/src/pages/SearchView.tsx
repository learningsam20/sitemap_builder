import React, { useState } from 'react';
import { useStore } from '../store';
import { useSelectedCrawl } from '../hooks/useCrawls';
import { api } from '../api/client';
import { SearchResult } from '../types';
import { useNavigate } from 'react-router-dom';
import { Search, Map, FileText, MousePointerClick, Loader } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';

export const SearchView: React.FC = () => {
  const crawlId = useSelectedCrawl()?.crawlId;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const navigate = useNavigate();

  const doSearch = async () => {
    if (!crawlId || !query.trim()) return;
    
    setLoading(true);
    setHasSearched(true);
    try {
      const data = await api.search(crawlId, query);
      setResults(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (!crawlId) return <EmptyState icon={<Map />} title="No crawl selected" description="Go to History to select a crawl." />;

  return (
    <div className="search-container">
      <div className="search-header">
        <h1 className="search-title">Semantic Search</h1>
        <p className="search-subtitle">Search across page purposes, content, and control labels using SQLite FTS5.</p>
      </div>

      <div className="search-form">
        <Search className="search-icon" size={20} />
        <input 
          type="text" 
          placeholder="Search semantic index..." 
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && doSearch()}
          className="search-input"
          style={{ paddingLeft: '48px', paddingRight: '100px' }}
        />
        <button onClick={doSearch} disabled={loading || !query.trim()} className="search-button">
          {loading ? 'Searching...' : 'Search'}
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {hasSearched && !loading && results.length === 0 && (
          <div style={{ textAlign: 'center', padding: 'var(--space-12)', color: 'var(--text-muted)' }}>
            No results found for "{query}". Try a different term.
          </div>
        )}

        {results.map((res, i) => (
          <div 
            key={i} 
            onClick={() => navigate(`/explorer?pageId=${(res.entity as any).pageId}`)}
            className="result-card"
          >
            <div className={`result-icon ${res.type === 'page' ? 'page' : 'control'}`}>
              {res.type === 'page' ? <FileText size={24} /> : <MousePointerClick size={24} />}
            </div>
            
            <div className="result-content">
              <div className="result-header">
                <h3 className="result-title">
                  {res.type === 'page' ? (res.entity as any).title : (res.entity as any).label || (res.entity as any).type}
                </h3>
                <span className="result-score">Score: {res.score.toFixed(2)}</span>
              </div>
              <div className="result-url">{res.pageUrl}</div>
              
              {res.type === 'page' ? (
                <p className="result-summary">{(res.entity as any).functionalitySummary}</p>
              ) : (
                <div className="result-controls">
                  <div className="result-badges">
                    <span className="badge badge-default">Action: {(res.entity as any).action}</span>
                    {(res.entity as any).normalizedAction && <span className="badge badge-accent">{(res.entity as any).normalizedAction}</span>}
                  </div>
                  <div className="code-snippet" title={(res.entity as any).selector}>{(res.entity as any).selector}</div>
                  {(res.entity as any).nearbyText && (
                    <div className="quote-snippet">"{(res.entity as any).nearbyText}"</div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
