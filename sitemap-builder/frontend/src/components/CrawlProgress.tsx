import { useEffect, useRef } from 'react';
import { CheckCircle, RefreshCw } from 'lucide-react';
import { useStore } from '../store';
import type { CrawlMetadata } from '../types';

interface Props {
  crawl: CrawlMetadata;
}

export function CrawlProgress({ crawl }: Props) {
  const refreshCrawl = useStore((s) => s.refreshCrawl);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  if (!crawl) return null;

  useEffect(() => {
    if (crawl.status !== 'running') return;

    intervalRef.current = setInterval(async () => {
      await refreshCrawl(crawl.crawlId);
    }, 3000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [crawl.crawlId, crawl.status, refreshCrawl]);

  if (crawl.status !== 'running') return null;

  const estimatedTotal = crawl.maxPages || 0;
  let pct = 0;
  
  const action = crawl.currentAction || '';
  if (action.startsWith('Crawling:') || action.startsWith('Finding public')) {
    pct = estimatedTotal > 0 ? Math.min((crawl.pagesVisited / estimatedTotal) * 50, 50) : 10;
  } else if (action.startsWith('Enriching')) {
    const match = action.match(/Enriching (\d+)\/(\d+):/);
    if (match) {
      const processed = parseInt(match[1], 10);
      const total = parseInt(match[2], 10);
      const enrichPct = total > 0 ? (processed / total) * 45 : 0;
      pct = 50 + enrichPct;
    } else {
      pct = 50;
    }
  } else if (action.startsWith('Finalizing')) {
    pct = 98;
  } else if (action === 'Complete') {
    pct = 100;
  } else {
    pct = 5;
  }

  return (
    <div
      style={{
        background: 'var(--color-purple-dim)',
        border: '1px solid rgba(124,58,237,0.3)',
        borderRadius: 10,
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        animation: 'fadeIn 0.3s both',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <RefreshCw
            size={14}
            color="var(--color-purple-light)"
            style={{ animation: 'spin 1.5s linear infinite' }}
          />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
            {crawl.currentAction || 'Crawling in progress...'}
          </span>
        </div>
        <span className="status-badge running">Running</span>
      </div>

      {/* Progress bar */}
      <div className="progress-bar">
        <div
          className="progress-fill animated"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Stats row */}
      <div
        style={{
          display: 'flex',
          gap: 20,
          fontSize: 12,
          color: 'var(--text-secondary)',
        }}
      >
        <span>
          📄 <strong style={{ color: 'var(--text-primary)' }}>{crawl.pagesVisited}</strong> pages
        </span>
        <span>
          🎛 <strong style={{ color: 'var(--text-primary)' }}>{crawl.controlsExtracted}</strong> controls
        </span>
        <span style={{ marginLeft: 'auto' }}>
          {pct.toFixed(1)}% {estimatedTotal > 0 && `(${estimatedTotal} max)`}
        </span>
      </div>

      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        Crawling{' '}
        <span style={{ color: 'var(--color-purple-light)' }}>
          {(() => {
            try { return new URL(crawl.seedUrl).hostname; } catch { return crawl.seedUrl; }
          })()}
        </span>{' '}
        · updates every 3s
      </div>
    </div>
  );
}

export function CrawlComplete({ crawl }: { crawl: CrawlMetadata }) {
  if (crawl.status !== 'complete') return null;
  return (
    <div
      style={{
        background: 'var(--color-green-dim)',
        border: '1px solid rgba(16,185,129,0.3)',
        borderRadius: 10,
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 13,
        color: 'var(--color-green)',
        animation: 'fadeIn 0.3s both',
      }}
    >
      <CheckCircle size={14} />
      Crawl complete · {crawl.pagesVisited} pages · {crawl.controlsExtracted} controls
      {crawl.durationMs && (
        <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 12 }}>
          {(crawl.durationMs / 1000).toFixed(1)}s
        </span>
      )}
    </div>
  );
}
