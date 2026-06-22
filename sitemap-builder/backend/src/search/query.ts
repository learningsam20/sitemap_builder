import { SQLiteStorageBackend } from '../storage/sqlite.js';
import { PageEntity, ControlEntity, SearchResult } from '../schemas.js';

export class QueryEngine {
  constructor(private db: SQLiteStorageBackend) {}

  getPage(crawlId: string, url: string): PageEntity | null {
    return this.db.getPage(crawlId, url);
  }

  findPages(crawlId: string, opts: {query?: string, category?: string, authRequired?: boolean}): PageEntity[] {
    let pages: PageEntity[] = [];
    if (opts.query) {
      pages = this.db.findPagesFTS(crawlId, opts.query);
    } else {
      pages = this.db.getAllPages(crawlId);
    }
    
    if (opts.category) pages = pages.filter(p => p.functionalityCategory === opts.category);
    if (opts.authRequired !== undefined) pages = pages.filter(p => p.authRequired === opts.authRequired);
    
    return pages;
  }

  findControls(crawlId: string, opts: {query?: string, pageUrl?: string, actionType?: string, section?: string}): ControlEntity[] {
    let controls: ControlEntity[] = [];
    if (opts.query) {
      controls = this.db.findControlsFTS(crawlId, opts.query);
    } else {
      controls = this.db.getControls(crawlId);
    }
    
    if (opts.pageUrl) {
      const page = this.db.getPage(crawlId, opts.pageUrl);
      if (page) controls = controls.filter(c => c.pageId === page.pageId);
      else controls = [];
    }
    
    if (opts.actionType) controls = controls.filter(c => c.action === opts.actionType || c.normalizedAction === opts.actionType);
    if (opts.section) controls = controls.filter(c => c.section === opts.section);
    
    return controls;
  }

  searchAll(crawlId: string, query: string): SearchResult[] {
    const pages = this.db.findPagesFTS(crawlId, query);
    const controls = this.db.findControlsFTS(crawlId, query);
    
    const results: SearchResult[] = [];
    
    pages.forEach((p, i) => {
      results.push({
        type: 'page',
        pageUrl: p.url,
        pageTitle: p.title,
        score: Math.max(0.1, 1.0 - (i * 0.1)), // Mock BM25 score
        entity: p
      });
    });
    
    controls.forEach((c, i) => {
      const p = this.db.getPageById(c.pageId);
      if (p) {
        results.push({
          type: 'control',
          pageUrl: p.url,
          pageTitle: p.title,
          score: Math.max(0.1, 0.9 - (i * 0.1)),
          entity: c
        });
      }
    });
    
    return results.sort((a, b) => b.score - a.score);
  }
}
