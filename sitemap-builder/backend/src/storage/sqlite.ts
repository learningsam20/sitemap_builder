import Database from 'better-sqlite3';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { initDatabase } from './schema.js';
import type {
  PageEntity,
  ControlEntity,
  EdgeEntity,
  CrawlMetadata,
  BoundingBox,
} from '../schemas.js';
import { StorageError } from '../errors.js';
import { generateId } from '../utils.js';

// ── helpers ──────────────────────────────────────────────────────────────────

function jsonArr(val: string[] | undefined): string {
  return JSON.stringify(val ?? []);
}

function parseArr(val: string | null): string[] {
  if (!val) return [];
  try {
    return JSON.parse(val) as string[];
  } catch {
    return [];
  }
}

function parseBbox(val: string | null): BoundingBox | undefined {
  if (!val) return undefined;
  try {
    return JSON.parse(val) as BoundingBox;
  } catch {
    return undefined;
  }
}

function boolToInt(v: boolean): number {
  return v ? 1 : 0;
}

function intToBool(v: number | null): boolean {
  return v === 1;
}

// ── row mappers ──────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToPage(row: any): PageEntity {
  return {
    pageId: row.page_id as string,
    crawlId: row.crawl_id as string,
    url: row.url as string,
    path: row.path as string,
    title: row.title as string,
    canonicalUrl: (row.canonical_url as string | null) ?? undefined,
    authRequired: intToBool(row.auth_required as number),
    depth: row.depth as number,
    status: row.status as PageEntity['status'],
    failureReason: (row.failure_reason as string | null) ?? undefined,
    failureCode: (row.failure_code as string | null) ?? undefined,
    functionalitySummary: (row.functionality_summary as string | null) ?? undefined,
    functionalityCategory: (row.functionality_category as string | null) ?? undefined,
    keyAttributes: (() => {
      try { return row.key_attributes ? JSON.parse(row.key_attributes) : undefined; } 
      catch { return undefined; }
    })(),
    primaryActions: parseArr(row.primary_actions as string | null),
    preconditions: parseArr(row.preconditions as string | null),
    destructiveActions: parseArr(row.destructive_actions as string | null),
    contentSummary: (row.content_summary as string | null) ?? undefined,
    screenshotPath: (row.screenshot_path as string | null) ?? undefined,
    crawledAt: row.crawled_at as string,
    updatedAt: (row.updated_at as string | null) ?? undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToControl(row: any): ControlEntity {
  return {
    controlId: row.control_id as string,
    pageId: row.page_id as string,
    crawlId: row.crawl_id as string,
    selector: row.selector as string,
    xpath: (row.xpath as string | null) ?? undefined,
    role: row.role as string,
    type: row.type as string,
    label: (row.label as string | null) ?? undefined,
    action: row.action as string,
    normalizedAction: (row.normalized_action as string | null) ?? undefined,
    confidence: (row.confidence as number | null) ?? undefined,
    visible: intToBool(row.visible as number),
    enabled: intToBool(row.enabled as number),
    href: (row.href as string | null) ?? undefined,
    bbox: parseBbox(row.bbox as string | null),
    nearbyText: (row.nearby_text as string | null) ?? undefined,
    section: (row.section as string | null) ?? undefined,
    updatedAt: (row.updated_at as string | null) ?? undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToEdge(row: any): EdgeEntity {
  return {
    edgeId: row.edge_id as string,
    crawlId: row.crawl_id as string,
    sourceId: row.source_id as string,
    targetId: row.target_id as string,
    edgeType: row.edge_type as EdgeEntity['edgeType'],
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToMeta(row: any): CrawlMetadata {
  return {
    crawlId: row.crawl_id as string,
    seedUrl: row.seed_url as string,
    startedAt: row.started_at as string,
    completedAt: (row.completed_at as string | null) ?? undefined,
    status: row.status as CrawlMetadata['status'],
    pagesVisited: row.pages_visited as number,
    pagesFailed: row.pages_failed as number,
    pagesSkipped: row.pages_skipped as number,
    controlsExtracted: row.controls_extracted as number,
    authMode: row.auth_mode as CrawlMetadata['authMode'],
    llmProvider: row.llm_provider as string,
    llmModel: row.llm_model as string,
    configHash: row.config_hash as string,
    scanType: (row.scan_type as CrawlMetadata['scanType']) || 'Pages and Controls',
    useLlm: row.use_llm === 1,
    failedPages: parseArr(row.failed_pages as string | null),
    currentAction: row.current_action ? String(row.current_action) : undefined,
    maxPages: row.max_pages !== null ? Number(row.max_pages) : 0,
    phaseTimes: row.phase_times ? JSON.parse(String(row.phase_times)) : undefined,
  };
}

// ── SQLiteStorageBackend ──────────────────────────────────────────────────────

export class SQLiteStorageBackend {
  private readonly db: InstanceType<typeof Database>;

  constructor(dbPath: string) {
    // Ensure directory exists
    const dir = dirname(dbPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    try {
      this.db = new Database(dbPath);
      initDatabase(this.db);
    } catch (err) {
      throw new StorageError(`Failed to open SQLite database at "${dbPath}": ${(err as Error).message}`);
    }
  }

  // ── Pages ──────────────────────────────────────────────────────────────────

  addPendingPage(crawlId: string, url: string, depth: number, authRequired: boolean): void {
    try {
      this.db
        .prepare(`
          INSERT INTO pages (
            page_id, crawl_id, url, path, depth, auth_required, status, crawled_at, primary_actions, preconditions, destructive_actions
          ) VALUES (
            @pageId, @crawlId, @url, @path, @depth, @authRequired, 'pending', @crawledAt, '[]', '[]', '[]'
          )
          ON CONFLICT(crawl_id, url) DO NOTHING
        `)
        .run({
          pageId: generateId(),
          crawlId,
          url,
          path: new URL(url).pathname,
          depth,
          authRequired: boolToInt(authRequired),
          crawledAt: new Date().toISOString()
        });
    } catch (e) {
      // Ignore URL parsing errors or duplicate inserts
    }
  }

  getPendingPages(crawlId: string): PageEntity[] {
    const rows = this.db
      .prepare(`SELECT * FROM pages WHERE crawl_id = ? AND status != 'success'`)
      .all(crawlId) as any[];
    return rows.map(rowToPage);
  }

  savePage(page: PageEntity): void {
    this.db
      .prepare(`
        INSERT INTO pages (
          page_id, crawl_id, url, path, title, canonical_url,
          auth_required, depth, status, failure_reason, failure_code,
          functionality_summary, functionality_category, key_attributes,
          primary_actions, preconditions, destructive_actions,
          content_summary, screenshot_path, crawled_at, updated_at
        ) VALUES (
          @pageId, @crawlId, @url, @path, @title, @canonicalUrl,
          @authRequired, @depth, @status, @failureReason, @failureCode,
          @functionalitySummary, @functionalityCategory, @keyAttributes,
          @primaryActions, @preconditions, @destructiveActions,
          @contentSummary, @screenshotPath, @crawledAt, @updatedAt
        )
        ON CONFLICT(crawl_id, url) DO UPDATE SET
          path = excluded.path,
          title = excluded.title,
          canonical_url = excluded.canonical_url,
          auth_required = excluded.auth_required,
          depth = excluded.depth,
          status = excluded.status,
          failure_reason = excluded.failure_reason,
          failure_code = excluded.failure_code,
          functionality_summary = excluded.functionality_summary,
          functionality_category = excluded.functionality_category,
          key_attributes = excluded.key_attributes,
          primary_actions = excluded.primary_actions,
          preconditions = excluded.preconditions,
          destructive_actions = excluded.destructive_actions,
          content_summary = excluded.content_summary,
          screenshot_path = excluded.screenshot_path,
          crawled_at = excluded.crawled_at,
          updated_at = excluded.updated_at
      `)
      .run({
        pageId: page.pageId,
        crawlId: page.crawlId,
        url: page.url,
        path: page.path,
        title: page.title,
        canonicalUrl: page.canonicalUrl ?? null,
        authRequired: boolToInt(page.authRequired),
        depth: page.depth,
        status: page.status,
        failureReason: page.failureReason ?? null,
        failureCode: page.failureCode ?? null,
        functionalitySummary: page.functionalitySummary ?? null,
        functionalityCategory: page.functionalityCategory ?? null,
        keyAttributes: page.keyAttributes ? JSON.stringify(page.keyAttributes) : null,
        primaryActions: jsonArr(page.primaryActions),
        preconditions: jsonArr(page.preconditions),
        destructiveActions: jsonArr(page.destructiveActions),
        contentSummary: page.contentSummary ?? null,
        screenshotPath: page.screenshotPath ?? null,
        crawledAt: page.crawledAt,
        updatedAt: page.updatedAt ?? null,
      });
  }

  updatePage(pageId: string, updates: Partial<PageEntity>): void {
    const setClauses: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const params: Record<string, any> = { pageId };

    if (updates.title !== undefined) { setClauses.push('title = @title'); params['title'] = updates.title; }
    if (updates.status !== undefined) { setClauses.push('status = @status'); params['status'] = updates.status; }
    if (updates.failureReason !== undefined) { setClauses.push('failure_reason = @failureReason'); params['failureReason'] = updates.failureReason; }
    if (updates.failureCode !== undefined) { setClauses.push('failure_code = @failureCode'); params['failureCode'] = updates.failureCode; }
    if (updates.functionalitySummary !== undefined) { setClauses.push('functionality_summary = @functionalitySummary'); params['functionalitySummary'] = updates.functionalitySummary; }
    if (updates.functionalityCategory !== undefined) { setClauses.push('functionality_category = @functionalityCategory'); params['functionalityCategory'] = updates.functionalityCategory; }
    if (updates.keyAttributes !== undefined) { setClauses.push('key_attributes = @keyAttributes'); params['keyAttributes'] = updates.keyAttributes ? JSON.stringify(updates.keyAttributes) : null; }
    if (updates.primaryActions !== undefined) { setClauses.push('primary_actions = @primaryActions'); params['primaryActions'] = jsonArr(updates.primaryActions); }
    if (updates.preconditions !== undefined) { setClauses.push('preconditions = @preconditions'); params['preconditions'] = jsonArr(updates.preconditions); }
    if (updates.destructiveActions !== undefined) { setClauses.push('destructive_actions = @destructiveActions'); params['destructiveActions'] = jsonArr(updates.destructiveActions); }
    if (updates.contentSummary !== undefined) { setClauses.push('content_summary = @contentSummary'); params['contentSummary'] = updates.contentSummary; }
    if (updates.screenshotPath !== undefined) { setClauses.push('screenshot_path = @screenshotPath'); params['screenshotPath'] = updates.screenshotPath; }
    if (updates.authRequired !== undefined) { setClauses.push('auth_required = @authRequired'); params['authRequired'] = boolToInt(updates.authRequired); }
    if (updates.updatedAt !== undefined) { setClauses.push('updated_at = @updatedAt'); params['updatedAt'] = updates.updatedAt; }

    if (setClauses.length === 0) return;
    this.db.prepare(`UPDATE pages SET ${setClauses.join(', ')} WHERE page_id = @pageId`).run(params);
  }

  getPage(crawlId: string, url: string): PageEntity | null {
    const row = this.db
      .prepare('SELECT * FROM pages WHERE crawl_id = ? AND url = ?')
      .get(crawlId, url);
    return row ? rowToPage(row) : null;
  }

  getPageById(pageId: string): PageEntity | null {
    const row = this.db.prepare('SELECT * FROM pages WHERE page_id = ?').get(pageId);
    return row ? rowToPage(row) : null;
  }

  getAllPages(crawlId: string): PageEntity[] {
    const rows = this.db.prepare('SELECT * FROM pages WHERE crawl_id = ?').all(crawlId);
    return rows.map(rowToPage);
  }

  findPagesFTS(crawlId: string, query: string): PageEntity[] {
    const rows = this.db
      .prepare(`
        SELECT p.* FROM pages p
        JOIN pages_fts f ON p.rowid = f.rowid
        WHERE f.crawl_id = ? AND pages_fts MATCH ?
        ORDER BY rank
      `)
      .all(crawlId, query);
    return rows.map(rowToPage);
  }

  // ── Controls ───────────────────────────────────────────────────────────────

  saveControl(control: ControlEntity): void {
    this.db
      .prepare(`
        INSERT INTO controls (
          control_id, page_id, crawl_id, selector, xpath, role, type,
          label, action, normalized_action, confidence,
          visible, enabled, href, bbox, nearby_text, section, updated_at
        ) VALUES (
          @controlId, @pageId, @crawlId, @selector, @xpath, @role, @type,
          @label, @action, @normalizedAction, @confidence,
          @visible, @enabled, @href, @bbox, @nearbyText, @section, @updatedAt
        )
        ON CONFLICT(crawl_id, page_id, selector) DO UPDATE SET
          xpath = excluded.xpath,
          role = excluded.role,
          type = excluded.type,
          label = excluded.label,
          action = excluded.action,
          normalized_action = excluded.normalized_action,
          confidence = excluded.confidence,
          visible = excluded.visible,
          enabled = excluded.enabled,
          href = excluded.href,
          bbox = excluded.bbox,
          nearby_text = excluded.nearby_text,
          section = excluded.section,
          updated_at = excluded.updated_at
      `)
      .run({
        controlId: control.controlId,
        pageId: control.pageId,
        crawlId: control.crawlId,
        selector: control.selector,
        xpath: control.xpath ?? null,
        role: control.role,
        type: control.type,
        label: control.label ?? null,
        action: control.action,
        normalizedAction: control.normalizedAction ?? null,
        confidence: control.confidence ?? null,
        visible: boolToInt(control.visible),
        enabled: boolToInt(control.enabled),
        href: control.href ?? null,
        bbox: control.bbox ? JSON.stringify(control.bbox) : null,
        nearbyText: control.nearbyText ?? null,
        section: control.section ?? null,
        updatedAt: control.updatedAt ?? null,
      });
  }

  updateControl(controlId: string, updates: Partial<ControlEntity>): void {
    const setClauses: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const params: Record<string, any> = { controlId };

    if (updates.label !== undefined) { setClauses.push('label = @label'); params['label'] = updates.label; }
    if (updates.normalizedAction !== undefined) { setClauses.push('normalized_action = @normalizedAction'); params['normalizedAction'] = updates.normalizedAction; }
    if (updates.confidence !== undefined) { setClauses.push('confidence = @confidence'); params['confidence'] = updates.confidence; }
    if (updates.visible !== undefined) { setClauses.push('visible = @visible'); params['visible'] = boolToInt(updates.visible); }
    if (updates.enabled !== undefined) { setClauses.push('enabled = @enabled'); params['enabled'] = boolToInt(updates.enabled); }
    if (updates.bbox !== undefined) { setClauses.push('bbox = @bbox'); params['bbox'] = updates.bbox ? JSON.stringify(updates.bbox) : null; }
    if (updates.updatedAt !== undefined) { setClauses.push('updated_at = @updatedAt'); params['updatedAt'] = updates.updatedAt; }

    if (setClauses.length === 0) return;
    this.db.prepare(`UPDATE controls SET ${setClauses.join(', ')} WHERE control_id = @controlId`).run(params);
  }

  getControls(crawlId: string, pageId?: string): ControlEntity[] {
    if (pageId) {
      const rows = this.db
        .prepare('SELECT * FROM controls WHERE crawl_id = ? AND page_id = ?')
        .all(crawlId, pageId);
      return rows.map(rowToControl);
    }
    const rows = this.db
      .prepare('SELECT * FROM controls WHERE crawl_id = ?')
      .all(crawlId);
    return rows.map(rowToControl);
  }

  findControlsFTS(crawlId: string, query: string): ControlEntity[] {
    const rows = this.db
      .prepare(`
        SELECT c.* FROM controls c
        JOIN controls_fts f ON c.rowid = f.rowid
        WHERE f.crawl_id = ? AND controls_fts MATCH ?
        ORDER BY rank
      `)
      .all(crawlId, query);
    return rows.map(rowToControl);
  }

  // ── Edges ──────────────────────────────────────────────────────────────────

  saveEdge(edge: EdgeEntity): void {
    this.db
      .prepare(`
        INSERT INTO edges (edge_id, crawl_id, source_id, target_id, edge_type)
        VALUES (@edgeId, @crawlId, @sourceId, @targetId, @edgeType)
        ON CONFLICT(crawl_id, source_id, target_id, edge_type) DO NOTHING
      `)
      .run({
        edgeId: edge.edgeId,
        crawlId: edge.crawlId,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        edgeType: edge.edgeType,
      });
  }

  getEdges(crawlId: string): EdgeEntity[] {
    const rows = this.db.prepare('SELECT * FROM edges WHERE crawl_id = ?').all(crawlId);
    return rows.map(rowToEdge);
  }

  // ── Crawl Metadata ─────────────────────────────────────────────────────────

  saveCrawlMetadata(meta: CrawlMetadata): void {
    this.db
      .prepare(`
        INSERT INTO crawl_metadata (
          crawl_id, seed_url, started_at, completed_at, status,
          pages_visited, pages_failed, pages_skipped, controls_extracted,
          auth_mode, llm_provider, llm_model, config_hash, scan_type, use_llm, failed_pages,
          current_action, max_pages, phase_times
        ) VALUES (
          @crawlId, @seedUrl, @startedAt, @completedAt, @status,
          @pagesVisited, @pagesFailed, @pagesSkipped, @controlsExtracted,
          @authMode, @llmProvider, @llmModel, @configHash, @scanType, @useLlm, @failedPages,
          @currentAction, @maxPages, @phaseTimes
        )
        ON CONFLICT(crawl_id) DO UPDATE SET
          completed_at = excluded.completed_at,
          status = excluded.status,
          pages_visited = excluded.pages_visited,
          pages_failed = excluded.pages_failed,
          pages_skipped = excluded.pages_skipped,
          controls_extracted = excluded.controls_extracted,
          failed_pages = excluded.failed_pages,
          current_action = excluded.current_action,
          max_pages = excluded.max_pages,
          use_llm = excluded.use_llm,
          phase_times = excluded.phase_times
      `)
      .run({
        crawlId: meta.crawlId,
        seedUrl: meta.seedUrl,
        startedAt: meta.startedAt,
        completedAt: meta.completedAt ?? null,
        status: meta.status,
        pagesVisited: meta.pagesVisited,
        pagesFailed: meta.pagesFailed,
        pagesSkipped: meta.pagesSkipped,
        controlsExtracted: meta.controlsExtracted,
        authMode: meta.authMode,
        llmProvider: meta.llmProvider,
        llmModel: meta.llmModel,
        configHash: meta.configHash,
        scanType: meta.scanType || 'Pages and Controls',
        useLlm: meta.useLlm === false ? 0 : 1,
        failedPages: jsonArr(meta.failedPages),
        currentAction: meta.currentAction ?? null,
        maxPages: meta.maxPages ?? 0,
        phaseTimes: meta.phaseTimes ? JSON.stringify(meta.phaseTimes) : null,
      });
  }

  updateCrawlMetadata(crawlId: string, updates: Partial<CrawlMetadata>): void {
    const setClauses: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const params: Record<string, any> = { crawlId };

    if (updates.completedAt !== undefined) { setClauses.push('completed_at = @completedAt'); params['completedAt'] = updates.completedAt; }
    if (updates.status !== undefined) { setClauses.push('status = @status'); params['status'] = updates.status; }
    if (updates.pagesVisited !== undefined) { setClauses.push('pages_visited = @pagesVisited'); params['pagesVisited'] = updates.pagesVisited; }
    if (updates.pagesFailed !== undefined) { setClauses.push('pages_failed = @pagesFailed'); params['pagesFailed'] = updates.pagesFailed; }
    if (updates.pagesSkipped !== undefined) { setClauses.push('pages_skipped = @pagesSkipped'); params['pagesSkipped'] = updates.pagesSkipped; }
    if (updates.controlsExtracted !== undefined) { setClauses.push('controls_extracted = @controlsExtracted'); params['controlsExtracted'] = updates.controlsExtracted; }
    if (updates.failedPages !== undefined) { setClauses.push('failed_pages = @failedPages'); params['failedPages'] = jsonArr(updates.failedPages); }
    if (updates.scanType !== undefined) { setClauses.push('scan_type = @scanType'); params['scanType'] = updates.scanType; }
    if (updates.useLlm !== undefined) { setClauses.push('use_llm = @useLlm'); params['useLlm'] = updates.useLlm ? 1 : 0; }
    if (updates.currentAction !== undefined) { setClauses.push('current_action = @currentAction'); params['currentAction'] = updates.currentAction; }
    if (updates.maxPages !== undefined) { setClauses.push('max_pages = @maxPages'); params['maxPages'] = updates.maxPages; }

    if (setClauses.length === 0) return;
    this.db
      .prepare(`UPDATE crawl_metadata SET ${setClauses.join(', ')} WHERE crawl_id = @crawlId`)
      .run(params);
  }

  getAllCrawls(): CrawlMetadata[] {
    const rows = this.db
      .prepare('SELECT * FROM crawl_metadata ORDER BY started_at DESC')
      .all();
    return rows.map(rowToMeta);
  }

  getCrawl(crawlId: string): CrawlMetadata | null {
    const row = this.db
      .prepare('SELECT * FROM crawl_metadata WHERE crawl_id = ?')
      .get(crawlId);
    return row ? rowToMeta(row) : null;
  }

  deleteCrawl(crawlId: string): void {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM edges WHERE crawl_id = ?').run(crawlId);
      this.db.prepare('DELETE FROM controls WHERE crawl_id = ?').run(crawlId);
      this.db.prepare('DELETE FROM pages WHERE crawl_id = ?').run(crawlId);
      this.db.prepare('DELETE FROM crawl_metadata WHERE crawl_id = ?').run(crawlId);
    })();
  }

  // ── LLM Cache ──────────────────────────────────────────────────────────────

  getLLMCache(promptHash: string, ttlHours: number): string | null {
    const ttlMs = ttlHours * 60 * 60 * 1000;
    const cutoff = Date.now() - ttlMs;
    const row = this.db
      .prepare(
        'SELECT response FROM llm_cache WHERE prompt_hash = ? AND created_at > ?'
      )
      .get(promptHash, cutoff) as { response: string } | undefined;
    return row?.response ?? null;
  }

  setLLMCache(promptHash: string, response: string): void {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO llm_cache (prompt_hash, response, created_at) VALUES (?, ?, ?)'
      )
      .run(promptHash, response, Date.now());
  }
}
