import { SQLiteStorageBackend } from '../storage/sqlite.js';
import { SiteMapDiff, PageEntity, ControlEntity, PageDiff, ControlDiff } from '../schemas.js';

export class SiteMapDiffer {
  diff(crawlIdA: string, crawlIdB: string, db: SQLiteStorageBackend): SiteMapDiff {
    const pagesA = db.getAllPages(crawlIdA);
    const pagesB = db.getAllPages(crawlIdB);
    
    const mapA = new Map(pagesA.map(p => [p.path, p]));
    const mapB = new Map(pagesB.map(p => [p.path, p]));
    
    const pageDiffs: PageDiff[] = [];
    let controlsAdded = 0, controlsRemoved = 0, controlsChanged = 0;
    let pagesAdded = 0, pagesRemoved = 0, pagesChanged = 0;
    
    // Check B against A
    for (const [path, pb] of mapB.entries()) {
      const pa = mapA.get(path);
      if (!pa) {
        const cb = db.getControls(crawlIdB, pb.pageId);
        controlsAdded += cb.length;
        pagesAdded++;
        pageDiffs.push({
          url: pb.url,
          type: 'added',
          changedFields: [],
          controlDiffs: cb.map(c => ({ selector: c.selector, type: 'added', changedFields: [], after: c }))
        });
      } else {
        // Exists in both
        const changedFields: string[] = [];
        if (pa.title !== pb.title) changedFields.push('title');
        if (pa.functionalityCategory !== pb.functionalityCategory) changedFields.push('functionalityCategory');
        
        const ca = db.getControls(crawlIdA, pa.pageId);
        const cb = db.getControls(crawlIdB, pb.pageId);
        
        const cmapA = new Map(ca.map(c => [c.selector, c]));
        const cmapB = new Map(cb.map(c => [c.selector, c]));
        
        const controlDiffs: ControlDiff[] = [];
        
        for (const [sel, cb_ctrl] of cmapB.entries()) {
          const ca_ctrl = cmapA.get(sel);
          if (!ca_ctrl) {
            controlsAdded++;
            controlDiffs.push({ selector: sel, type: 'added', changedFields: [], after: cb_ctrl });
          } else {
            const ctrlFields: string[] = [];
            if (ca_ctrl.label !== cb_ctrl.label) ctrlFields.push('label');
            if (ca_ctrl.action !== cb_ctrl.action) ctrlFields.push('action');
            if (ca_ctrl.visible !== cb_ctrl.visible) ctrlFields.push('visible');
            
            if (ctrlFields.length > 0) {
              controlsChanged++;
              controlDiffs.push({ selector: sel, type: 'changed', changedFields: ctrlFields, before: ca_ctrl, after: cb_ctrl });
            }
          }
        }
        
        for (const [sel, ca_ctrl] of cmapA.entries()) {
          if (!cmapB.has(sel)) {
            controlsRemoved++;
            controlDiffs.push({ selector: sel, type: 'removed', changedFields: [], before: ca_ctrl });
          }
        }
        
        if (changedFields.length > 0 || controlDiffs.length > 0) {
          if (changedFields.length > 0) pagesChanged++;
          pageDiffs.push({ url: pb.url, type: 'changed', changedFields, controlDiffs });
        }
      }
    }
    
    // Check A against B (removed)
    for (const [path, pa] of mapA.entries()) {
      if (!mapB.has(path)) {
        const ca = db.getControls(crawlIdA, pa.pageId);
        controlsRemoved += ca.length;
        pagesRemoved++;
        pageDiffs.push({
          url: pa.url,
          type: 'removed',
          changedFields: [],
          controlDiffs: ca.map(c => ({ selector: c.selector, type: 'removed', changedFields: [], before: c }))
        });
      }
    }
    
    return {
      crawlIdA, crawlIdB, computedAt: new Date().toISOString(),
      summary: { pagesAdded, pagesRemoved, pagesChanged, controlsAdded, controlsRemoved, controlsChanged },
      pageDiffs
    };
  }
}
