import { SQLiteStorageBackend } from '../storage/sqlite.js';
import * as fs from 'fs';
import * as path from 'path';

export class JSONExporter {
  async export(crawlId: string, db: SQLiteStorageBackend, outputDir: string): Promise<void> {
    const meta = db.getCrawl(crawlId);
    if (!meta) throw new Error('Crawl not found');
    
    const pages = db.getAllPages(crawlId);
    const result = {
      crawlId: meta.crawlId,
      crawledAt: meta.startedAt,
      seedUrl: meta.seedUrl,
      totalPages: pages.length,
      totalControls: meta.controlsExtracted,
      pages: pages.map(p => {
        const controls = db.getControls(crawlId, p.pageId);
        return {
          ...p,
          controls
        };
      })
    };
    
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, 'sitemap.json'), JSON.stringify(result, null, 2));
  }
}
