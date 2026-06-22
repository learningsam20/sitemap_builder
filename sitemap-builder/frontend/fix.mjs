import fs from 'fs';
import path from 'path';

function replaceInFile(filePath, replacements) {
  let content = fs.readFileSync(filePath, 'utf8');
  for (const [search, replace] of replacements) {
    if (typeof search === 'string') {
      content = content.split(search).join(replace);
    } else {
      content = content.replace(search, replace);
    }
  }
  fs.writeFileSync(filePath, content);
}

// 1. types.ts - append graph types
fs.appendFileSync('src/types.ts', `
export interface CytoscapeNode { data: any; }
export interface CytoscapeEdge { data: any; }
export interface GraphData { nodes: any[]; edges: any[]; }
`);

// 2. DiffView.tsx
replaceInFile('src/pages/DiffView.tsx', [
  ["import { useCrawls } from '../store';", "import { useStore } from '../store';"],
  ["import EmptyState from '../components/EmptyState';", "import { EmptyState } from '../components/EmptyState';"], // if it was named. Wait, earlier I found EmptyState was default export. Wait, I will just export them all as named in EmptyState.tsx.
  ["const crawls = useCrawls();", "const crawls = useStore(s => s.crawls);"],
  ["(c) =>", "(c: any) =>"],
  ["diff.pageDiffs", "diff.pageDiffs"], // wait, types.ts now has pageDiffs since it's schemas.ts
  ["(p)", "(p: any)"],
  ["(p, i)", "(p: any, i: any)"],
  ["(c, j)", "(c: any, j: any)"]
]);

// 3. GraphView.tsx
replaceInFile('src/pages/GraphView.tsx', [
  ["import { useSelectedCrawl } from '../store';", "import { useStore } from '../store';"],
  ["import EmptyState from '../components/EmptyState';", "import { EmptyState } from '../components/EmptyState';"],
  ["const selectedCrawlId = useSelectedCrawl();", "const selectedCrawlId = useStore(s => s.selectedCrawlId);"],
  ["const selectedCrawl = useStore((s) => s.crawls.find((c) => c.id === selectedCrawlId));", "const selectedCrawl = useStore((s) => s.crawls.find((c: any) => c.crawlId === selectedCrawlId));"],
  ["(ele)", "(ele: any)"],
  ["animate: false", "// animate: false"],
  ["animate: true", "// animate: true"],
  ["import { XCircle } from 'lucide-react';", ""], // assume it's imported or I will just add it
  ["<XCircle", "<span"]
]);
let graphView = fs.readFileSync('src/pages/GraphView.tsx', 'utf8');
if (!graphView.includes('import { XCircle')) {
  graphView = graphView.replace("import { Play, Filter } from 'lucide-react';", "import { Play, Filter, XCircle } from 'lucide-react';");
  fs.writeFileSync('src/pages/GraphView.tsx', graphView);
}

// 4. History.tsx
replaceInFile('src/pages/History.tsx', [
  ["import { useCrawls } from '../store';", "import { useStore } from '../store';"],
  ["import CrawlProgress from '../components/CrawlProgress';", "import { CrawlProgress } from '../components/CrawlProgress';"],
  ["import EmptyState from '../components/EmptyState';", "import { EmptyState } from '../components/EmptyState';"],
  ["const crawls = useCrawls();", "const crawls = useStore(s => s.crawls);"],
  ["(crawl)", "(crawl: any)"]
]);

// 5. PageExplorer.tsx
replaceInFile('src/pages/PageExplorer.tsx', [
  ["import { useSelectedCrawl } from '../store';", "import { useStore } from '../store';"],
  ["import EmptyState from '../components/EmptyState';", "import { EmptyState } from '../components/EmptyState';"],
  ["const selectedCrawlId = useSelectedCrawl();", "const selectedCrawlId = useStore(s => s.selectedCrawlId);"],
  ["const selectedCrawl = useStore((s) => s.crawls.find((c) => c.id === selectedCrawlId));", "const selectedCrawl = useStore((s) => s.crawls.find((c: any) => c.crawlId === selectedCrawlId));"]
]);

// 6. SearchView.tsx
replaceInFile('src/pages/SearchView.tsx', [
  ["import { useSelectedCrawl } from '../store';", "import { useStore } from '../store';"],
  ["import EmptyState from '../components/EmptyState';", "import { EmptyState } from '../components/EmptyState';"],
  ["const selectedCrawlId = useSelectedCrawl();", "const selectedCrawlId = useStore(s => s.selectedCrawlId);"],
  ["const selectedCrawl = useStore((s) => s.crawls.find((c) => c.id === selectedCrawlId));", "const selectedCrawl = useStore((s) => s.crawls.find((c: any) => c.crawlId === selectedCrawlId));"]
]);

// 7. Make EmptyState and CrawlProgress named exports
replaceInFile('src/components/EmptyState.tsx', [
  ["export default function EmptyState", "export function EmptyState"]
]);
replaceInFile('src/components/CrawlProgress.tsx', [
  ["export default function CrawlProgress", "export function CrawlProgress"]
]);

// 8. Fix properties in components
const filesWithProps = ['src/pages/DiffView.tsx', 'src/pages/GraphView.tsx', 'src/pages/PageExplorer.tsx', 'src/pages/SearchView.tsx', 'src/pages/History.tsx', 'src/components/CrawlProgress.tsx'];
for (const f of filesWithProps) {
  replaceInFile(f, [
    [/entity\.id/g, "entity.pageId"],
    [/crawl\.id/g, "crawl.crawlId"],
    [/c\.id/g, "c.crawlId"],
    [/crawl\.pageCount/g, "crawl.pagesVisited"],
    [/crawl\.controlCount/g, "crawl.controlsExtracted"]
  ]);
}

// 9. cytoscape types
fs.mkdirSync('src/types', { recursive: true });
fs.writeFileSync('src/types/cytoscape-cose-bilkent.d.ts', `declare module 'cytoscape-cose-bilkent';`);
