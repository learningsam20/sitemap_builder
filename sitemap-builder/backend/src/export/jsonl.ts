import { SQLiteStorageBackend } from '../storage/sqlite.js';
import * as fs from 'fs';
import * as path from 'path';

export class JSONLExporter {
  async export(crawlId: string, db: SQLiteStorageBackend, outputDir: string): Promise<void> {
    const controls = db.getControls(crawlId);
    let output = '';
    
    for (const c of controls) {
      const page = db.getPageById(c.pageId);
      const row = {
        controlId: c.controlId,
        pageUrl: page?.url || '',
        pageTitle: page?.title || '',
        label: c.label,
        type: c.type,
        action: c.action,
        normalizedAction: c.normalizedAction,
        nearbyText: c.nearbyText,
        section: c.section,
        selector: c.selector
      };
      output += JSON.stringify(row) + '\n';
    }
    
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, 'controls.jsonl'), output);
  }
}
