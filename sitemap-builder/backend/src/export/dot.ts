import { SQLiteStorageBackend } from '../storage/sqlite.js';
import * as fs from 'fs';
import * as path from 'path';

export class DOTExporter {
  async export(crawlId: string, db: SQLiteStorageBackend, graph: object, outputDir: string): Promise<void> {
    const pages = db.getAllPages(crawlId);
    const edges = db.getEdges(crawlId);
    
    let dot = 'digraph SiteMap {\n';
    dot += '  node [shape=box, style=filled, fontname="Helvetica"];\n';
    dot += '  edge [fontname="Helvetica"];\n';
    
    for (const p of pages) {
      const color = p.authRequired ? 'gold' : 'lightblue';
      dot += `  "page_${p.pageId}" [label="${p.title || p.url}", fillcolor="${color}", shape=ellipse];\n`;
    }
    
    for (const p of pages) {
      const controls = db.getControls(crawlId, p.pageId);
      if (controls.length > 0) {
        dot += `  subgraph cluster_${p.pageId} {\n`;
        dot += `    label="Controls for ${p.path}";\n`;
        dot += `    color=lightgrey;\n`;
        for (const c of controls) {
          dot += `    "control_${c.controlId}" [label="${c.label || c.type}", shape=box, fillcolor=grey90];\n`;
          dot += `    "page_${p.pageId}" -> "control_${c.controlId}" [style=dotted, color=grey];\n`;
        }
        dot += `  }\n`;
      }
    }
    
    for (const e of edges) {
      const srcType = e.sourceId.startsWith('page:') ? 'page' : 'control';
      const tgtType = e.targetId.startsWith('page:') ? 'page' : 'control';
      const src = `${srcType}_${e.sourceId.split(':')[1]}`;
      const tgt = `${tgtType}_${e.targetId.split(':')[1]}`;
      
      if (e.edgeType === 'LINKS_TO') {
        dot += `  "${src}" -> "${tgt}" [color=grey];\n`;
      } else if (e.edgeType === 'NAVIGATES_TO') {
        dot += `  "${src}" -> "${tgt}" [style=dashed, color=blue];\n`;
      }
    }
    
    dot += '}\n';
    
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(path.join(outputDir, 'graph.dot'), dot);
  }
}
