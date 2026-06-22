import { useEffect, useRef } from 'react';
import { useStore } from '../store';
import type { CrawlMetadata } from '../types';

export function useCrawls() {
  const crawls = useStore((s) => s.crawls);
  const isLoading = useStore((s) => s.isLoading);
  return { crawls, isLoading };
}

export function useSelectedCrawl(): CrawlMetadata | null {
  const crawls = useStore((s) => s.crawls);
  const selectedCrawlId = useStore((s) => s.selectedCrawlId);
  return crawls.find((c) => c.crawlId === selectedCrawlId) ?? null;
}

export function usePollCrawl(crawlId: string | null): void {
  const refreshCrawl = useStore((s) => s.refreshCrawl);
  const crawls = useStore((s) => s.crawls);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!crawlId) return;

    const crawl = crawls.find((c) => c.crawlId === crawlId);
    if (!crawl || crawl.status !== 'running') return;

    intervalRef.current = setInterval(async () => {
      await refreshCrawl(crawlId);
      // Check again — stop if no longer running
      const updated = useStore.getState().crawls.find((c) => c.crawlId === crawlId);
      if (updated && updated.status !== 'running' && intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }, 3000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crawlId, crawls.find((c) => c.crawlId === crawlId)?.status]);
}
