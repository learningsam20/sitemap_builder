import { useState, useEffect, useRef } from 'react';
import { api } from '../api/client';
import type { GraphData } from '../types';

interface UseGraphResult {
  graphData: GraphData | null;
  isLoading: boolean;
  error: string | null;
}

export function useGraph(crawlId: string | null): UseGraphResult {
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, GraphData>>(new Map());

  useEffect(() => {
    if (!crawlId) {
      setGraphData(null);
      return;
    }

    // Return cached if available
    const cached = cacheRef.current.get(crawlId);
    if (cached) {
      setGraphData(cached);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    api
      .getGraph(crawlId)
      .then((data) => {
        if (!cancelled) {
          cacheRef.current.set(crawlId, data);
          setGraphData(data);
        }
      })
      .catch((err) => {
        if (!cancelled) setError((err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [crawlId]);

  return { graphData, isLoading, error };
}
