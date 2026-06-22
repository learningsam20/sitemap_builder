import type {
  CrawlMetadata,
  PageEntity,
  ControlEntity,
  GraphData,
  GraphPathStep,
  SearchResult,
  SiteMapDiff,
} from '../types';

// ─── Error ────────────────────────────────────────────────────────────────────
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── Client ───────────────────────────────────────────────────────────────────
class ApiClient {
  private baseUrl: string;

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl;
  }

  private async request<T>(
    path: string,
    options?: RequestInit,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    
    const headers: Record<string, string> = { ...options?.headers as Record<string, string> };
    if (options?.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        message = body.error ?? body.message ?? message;
      } catch {
        // ignore JSON parse errors
      }
      throw new ApiError(res.status, message);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  // ─── Crawls ────────────────────────────────────────────────────────────────

  getCrawls(): Promise<CrawlMetadata[]> {
    return this.request('/crawls');
  }

  getCrawl(crawlId: string): Promise<CrawlMetadata> {
    return this.request(`/crawls/${crawlId}`);
  }

  startCrawl(body: {
    seedUrl: string;
    authMode?: string;
    maxDepth?: number;
    maxPages?: number;
    scanType?: string;
    useLlm?: boolean;
  }): Promise<{ crawlId: string }> {
    return this.request('/crawls', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async deleteCrawl(id: string): Promise<void> {
    await this.request(`/crawls/${id}`, { method: 'DELETE' });
  }

  async resumeCrawl(id: string): Promise<void> {
    await this.request(`/crawls/${id}/resume`, { method: 'POST' });
  }

  async getSettings(): Promise<any> {
    return this.request('/settings');
  }

  async saveSettings(settings: Record<string, string>): Promise<void> {
    await this.request('/settings', { method: 'POST', body: JSON.stringify(settings) });
  }



  // ─── Pages ─────────────────────────────────────────────────────────────────

  getPages(
    crawlId: string,
    opts?: { q?: string; category?: string; authRequired?: boolean },
  ): Promise<PageEntity[]> {
    const params = new URLSearchParams();
    if (opts?.q) params.set('q', opts.q);
    if (opts?.category) params.set('category', opts.category);
    if (opts?.authRequired !== undefined)
      params.set('authRequired', String(opts.authRequired));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this.request(`/crawls/${crawlId}/pages${qs}`);
  }

  getPage(
    crawlId: string,
    pageId: string,
  ): Promise<PageEntity & { controls: ControlEntity[] }> {
    return this.request(`/crawls/${crawlId}/pages/${pageId}`);
  }

  // ─── Graph ─────────────────────────────────────────────────────────────────

  getGraph(crawlId: string): Promise<GraphData> {
    return this.request(`/crawls/${crawlId}/graph`);
  }

  getPath(
    crawlId: string,
    from: string,
    to: string,
  ): Promise<GraphPathStep[]> {
    return this.request(
      `/crawls/${crawlId}/path?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );
  }

  // ─── Search ────────────────────────────────────────────────────────────────

  search(
    crawlId: string,
    q: string,
    opts?: { type?: string; actionType?: string },
  ): Promise<SearchResult[]> {
    const params = new URLSearchParams({ q });
    if (opts?.type) params.set('type', opts.type);
    if (opts?.actionType) params.set('actionType', opts.actionType);
    return this.request(`/search/${crawlId}?${params.toString()}`);
  }

  // ─── Diff ──────────────────────────────────────────────────────────────────

  getDiff(crawlIdA: string, crawlIdB: string): Promise<SiteMapDiff> {
    return this.request(`/diff?a=${crawlIdA}&b=${crawlIdB}`);
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────
export const api = new ApiClient();
