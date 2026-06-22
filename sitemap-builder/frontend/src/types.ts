// TypeScript interfaces / schemas for SiteMap Builder entities

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageEntity {
  pageId: string;
  crawlId: string;
  url: string;
  path: string;
  title: string;
  canonicalUrl?: string;
  authRequired: boolean;
  depth: number;
  status: 'success' | 'failed' | 'skipped' | 'pending';
  failureReason?: string;
  failureCode?: string;
  functionalitySummary?: string;
  functionalityCategory?: string;
  keyAttributes?: { name: string; description: string }[];
  primaryActions: string[];
  preconditions: string[];
  destructiveActions: string[];
  contentSummary?: string;
  screenshotPath?: string;
  crawledAt: string;
  updatedAt?: string;
}

export interface ControlEntity {
  controlId: string;
  pageId: string;
  crawlId: string;
  selector: string;
  xpath?: string;
  role: string;
  type: string;
  label?: string;
  action: string;
  normalizedAction?: string;
  confidence?: number;
  visible: boolean;
  enabled: boolean;
  href?: string;
  bbox?: BoundingBox;
  nearbyText?: string;
  section?: string;
  updatedAt?: string;
}

export interface EdgeEntity {
  edgeId: string;
  crawlId: string;
  sourceId: string;
  targetId: string;
  edgeType: 'LINKS_TO' | 'CONTAINS' | 'NAVIGATES_TO' | 'TRIGGERS_MODAL';
}

export interface CrawlMetadata {
  crawlId: string;
  id?: string;
  seedUrl: string;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  status: 'running' | 'success' | 'partial' | 'failed' | 'complete';
  pagesVisited: number;
  pageCount?: number;
  pagesFailed: number;
  pagesSkipped: number;
  controlsExtracted: number;
  controlCount?: number;
  authMode: 'none' | 'manual' | 'scripted';
  llmProvider: string;
  llmModel: string;
  configHash: string;
  scanType?: 'Pages Only' | 'Pages and Controls';
  useLlm?: boolean;
  failedPages: string[];
  currentAction?: string;
  maxPages?: number;
  phaseTimes?: {
    crawling?: number;
    enrichment?: number;
    graph?: number;
  };
}

export interface ControlDiff {
  selector: string;
  type: 'added' | 'removed' | 'changed';
  before?: Partial<ControlEntity>;
  after?: Partial<ControlEntity>;
  changedFields?: string[];
}

export interface PageDiff {
  url: string;
  type: 'added' | 'removed' | 'changed';
  changeType?: 'added' | 'removed' | 'changed';
  before?: Partial<PageEntity>;
  after?: Partial<PageEntity>;
  changedFields?: string[];
  controlDiffs?: ControlDiff[];
}

export interface SiteMapDiff {
  crawlIdA: string;
  crawlIdB: string;
  computedAt: string;
  summary: {
    pagesAdded: number;
    pagesRemoved: number;
    pagesChanged: number;
    controlsAdded: number;
    controlsRemoved: number;
    controlsChanged: number;
  };
  pageDiffs: PageDiff[];
  pages?: PageDiff[];
}

export interface GraphPathStep {
  type: 'page' | 'control' | 'edge';
  id: string;
  label: string;
  url?: string;
  edgeType?: string;
}

export interface SearchResult {
  type: 'page' | 'control';
  pageUrl: string;
  pageTitle: string;
  score: number;
  entity: PageEntity | ControlEntity;
}

export interface CytoscapeNode { data: any; }
export interface CytoscapeEdge { data: any; }
export interface GraphData { nodes: any[]; edges: any[]; }
