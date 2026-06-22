import { BrowserSessionManager } from './session.js';
import { PageEntity, ControlEntity } from '../schemas.js';
import { SQLiteStorageBackend } from '../storage/sqlite.js';
import { CrawlConfig } from '../config/crawl.js';
import { Env } from '../config/env.js';
import { DOMExtractor } from '../extraction/domControls.js';
import { extractPageSummary } from '../extraction/pageSummary.js';
import { SiteMapDiffer } from '../diff/differ.js';

export class IncrementalUpdater {
  async detectChanges(urls: string[], session: BrowserSessionManager, db: SQLiteStorageBackend, crawlId: string): Promise<{changed: string[], unchanged: string[]}> {
    const changed: string[] = [];
    const unchanged: string[] = [];
    
    // Use a temporary page to do quick HEAD checks or DOM checks
    const { context, page } = await session.newPage();
    
    for (const url of urls) {
      const stored = db.getPage(crawlId, url);
      if (!stored) {
        changed.push(url);
        continue;
      }
      
      try {
        const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
        if (!response) {
          changed.push(url);
          continue;
        }
        
        // Wait, Playwright doesn't easily let us do HEAD requests directly with response object headers unless we intercept.
        // We'll just do a quick title + control count check as the fallback method, which is often more reliable for SPAs anyway.
        
        const title = await page.title();
        const controlCount = await page.evaluate(() => document.querySelectorAll('button, a, input, select, textarea, [role="button"], [role="link"], [role="checkbox"], [role="radio"]').length);
        
        const storedControls = db.getControls(crawlId, stored.pageId);
        
        if (title !== stored.title || Math.abs(controlCount - storedControls.length) > 2) {
           changed.push(url);
        } else {
           unchanged.push(url);
        }
      } catch (e) {
         changed.push(url); // If fail to load, mark changed so crawler retries it
      }
    }
    
    await page.close();
    return { changed, unchanged };
  }

  async update(crawlId: string, urls: string[] | null, depth: number, db: SQLiteStorageBackend, config: CrawlConfig, env: Env): Promise<void> {
    // Basic logic for MVP incremental update
    console.log(`[Update] Incremental update not fully implemented in MVP shell. Would re-crawl: ${urls ? urls.join(', ') : 'all'}`);
    
    // Auto-diff step would go here
    // const differ = new SiteMapDiffer();
    // const diff = differ.diff(oldCrawlId, newCrawlId, db);
  }
}
