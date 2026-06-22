import { create } from 'zustand';
import { api } from '../api/client';
import type { CrawlMetadata } from '../types';

export type ActivePage = 'history' | 'graph' | 'explorer' | 'search' | 'diff';

interface AppState {
  crawls: CrawlMetadata[];
  selectedCrawlId: string | null;
  activePage: ActivePage;
  isLoading: boolean;
  error: string | null;
  theme: 'dark' | 'light';

  // Actions
  loadCrawls: () => Promise<void>;
  selectCrawl: (id: string | null) => void;
  setActivePage: (page: ActivePage) => void;
  refreshCrawl: (id: string) => Promise<void>;
  deleteCrawl: (id: string) => Promise<void>;
  startCrawl: (
    url: string,
    authMode?: string,
    maxDepth?: number,
    maxPages?: number,
    scanType?: string,
    useLlm?: boolean,
  ) => Promise<string>;
  clearError: () => void;
  toggleTheme: () => void;
}

export const useStore = create<AppState>((set, get) => ({
  crawls: [],
  selectedCrawlId: null,
  activePage: 'history',
  isLoading: false,
  error: null,
  theme: (localStorage.getItem('theme') as 'dark' | 'light') || 'dark',

  toggleTheme: () => set((state) => {
    const newTheme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
    return { theme: newTheme };
  }),

  loadCrawls: async () => {
    set({ isLoading: true, error: null });
    try {
      const crawls = await api.getCrawls();
      set({
        crawls: crawls.sort(
          (a, b) =>
            new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
        ),
        isLoading: false,
      });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
    }
  },

  selectCrawl: (id) => set({ selectedCrawlId: id }),

  setActivePage: (page) => set({ activePage: page }),

  refreshCrawl: async (id) => {
    try {
      const updated = await api.getCrawl(id);
      set((state) => ({
        crawls: state.crawls.map((c) => (c.crawlId === id ? updated : c)),
      }));
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  deleteCrawl: async (id) => {
    set({ isLoading: true, error: null });
    try {
      await api.deleteCrawl(id);
      const { selectedCrawlId } = get();
      set((state) => ({
        crawls: state.crawls.filter((c) => c.crawlId !== id),
        selectedCrawlId: selectedCrawlId === id ? null : selectedCrawlId,
        isLoading: false,
      }));
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
    }
  },

  startCrawl: async (url, authMode = 'none', maxDepth, maxPages, scanType, useLlm) => {
    set({ isLoading: true, error: null });
    try {
      const { crawlId } = await api.startCrawl({
        seedUrl: url,
        authMode,
        maxDepth,
        maxPages,
        scanType,
        useLlm,
      });
      // Load full crawl metadata
      const newCrawl = await api.getCrawl(crawlId);
      set((state) => ({
        crawls: [newCrawl, ...state.crawls],
        selectedCrawlId: crawlId,
        isLoading: false,
      }));
      return crawlId;
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
      throw err;
    }
  },

  clearError: () => set({ error: null }),
  resumeCrawl: async (id) => {
    set({ isLoading: true, error: null });
    try {
      await api.resumeCrawl(id);
      await get().refreshCrawl(id);
      set({ isLoading: false });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
      throw err;
    }
  },
}));
