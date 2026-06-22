import PQueue from 'p-queue';
import { CrawlConfig } from '../config/crawl.js';
import { Env } from '../config/env.js';
import { SQLiteStorageBackend } from '../storage/sqlite.js';
import { LLMProvider } from '../llm/base.js';
import { BrowserSessionManager } from './session.js';
import { DiscoveryEngine } from './discovery.js';
import { DOMExtractor } from '../extraction/domControls.js';
import { extractPageSummary } from '../extraction/pageSummary.js';
import { SemanticEnrichmentLayer } from '../extraction/semanticEnrichment.js';
import { ManualLoginHandler } from '../auth/manualLogin.js';
import { ScriptedLoginHandler } from '../auth/scriptedLogin.js';
import { GraphBuilder } from '../graph/builder.js';
import { generateId } from '../utils.js';
import { CrawlMetadata, PageEntity, ControlEntity } from '../schemas.js';

interface QueueItem {
  url: string;
  depth: number;
}

export class CrawlOrchestrator {
  private queue: PQueue;
  private enrichmentQueue: PQueue;
  private visitedUrls = new Set<string>();
  private pagesProcessed = 0;
  private pagesFailed = 0;
  private controlsCount = 0;
  private authQueue: QueueItem[] = [];
  private sessionMgr = new BrowserSessionManager();
  private discovery = new DiscoveryEngine();
  private domExtractor: DOMExtractor;
  private enricher: SemanticEnrichmentLayer;
  private currentCrawlId: string = '';
  
  constructor(
    private config: CrawlConfig,
    private env: Env,
    private db: SQLiteStorageBackend,
    private llm: LLMProvider
  ) {
    this.queue = new PQueue({ concurrency: this.config.concurrency || 1 });
    this.enrichmentQueue = new PQueue({ concurrency: this.env.ENRICHMENT_CONCURRENCY || 5 });
    this.enricher = new SemanticEnrichmentLayer(this.llm, this.db, this.env);
    this.domExtractor = new DOMExtractor(this.config);
  }

  async crawl(crawlId: string, isResume = false): Promise<CrawlMetadata> {
    console.log(`[Orchestrator] Starting crawl ${crawlId} (Resume: ${isResume})`);
    this.currentCrawlId = crawlId;
    
    let meta: CrawlMetadata;
    
    if (isResume) {
      const existing = this.db.getCrawl(crawlId);
      if (!existing) throw new Error("Crawl not found to resume");
      meta = existing;
      meta.status = 'running';
      meta.currentAction = 'Resuming crawl...';
      this.pagesProcessed = meta.pagesVisited || 0;
      this.pagesFailed = meta.pagesFailed || 0;
      this.controlsCount = meta.controlsExtracted || 0;
      
      const allPages = this.db.getAllPages(crawlId);
      for (const p of allPages) {
        if (p.status === 'success') {
          this.visitedUrls.add(p.url);
          if (!p.functionalitySummary) {
            this.enrichmentQueue.add(async () => {
              this.db.updateCrawlMetadata(this.currentCrawlId, { currentAction: `Enriching: ${p.path} | C: ${this.queue.size} E: ${this.enrichmentQueue.size}` });
              const controls = this.db.getControls(this.currentCrawlId, p.pageId);
              const enriched = await this.enricher.enrichPage(p, controls);
              if (Object.keys(enriched).length > 0) {
                this.db.updatePage(p.pageId, enriched);
              }
            });
          }
        }
      }
    } else {
      meta = {
        crawlId,
        seedUrl: Array.isArray(this.config.seedUrl) ? this.config.seedUrl[0] : this.config.seedUrl,
        startedAt: new Date().toISOString(),
        status: 'running',
        pagesVisited: 0,
        pagesFailed: 0,
        pagesSkipped: 0,
        controlsExtracted: 0,
        authMode: this.config.auth?.mode || 'none',
        llmProvider: this.env.LLM_PROVIDER,
        llmModel: this.llm.model,
        configHash: 'hash',
        failedPages: [],
        currentAction: 'Starting crawl...',
        maxPages: this.config.maxPages || 100
      };
      this.db.saveCrawlMetadata(meta);
    }
    
    this.db.updateCrawlMetadata(crawlId, meta);

    const t0 = Date.now();

    await this.sessionMgr.launch(false);
    
    const initialContextOpts = {};
    const { context: publicContext } = await this.sessionMgr.newPage(initialContextOpts);
    
    let pendingPages: PageEntity[] = [];
    if (isResume) {
      pendingPages = this.db.getPendingPages(crawlId);
      for (const p of pendingPages) {
        if (p.authRequired) {
          this.authQueue.push({ url: p.url, depth: p.depth });
        } else {
          this.enqueue(p.url, p.depth, false);
        }
      }
    }

    if (!isResume || (pendingPages.length === 0 && this.pagesProcessed === 0)) {
      const initialUrl = Array.isArray(this.config.seedUrl) ? this.config.seedUrl[0] : this.config.seedUrl;
      this.db.updateCrawlMetadata(crawlId, { currentAction: `Finding public pages...` });
      this.enqueue(initialUrl, 0);
    }
    await this.queue.onIdle();
    
    let authState: object | null = null;
    if (this.config.auth && this.config.auth.mode !== 'none') {
      console.log(`[Orchestrator] Beginning Auth phase (${this.config.auth.mode})`);
      this.db.updateCrawlMetadata(crawlId, { currentAction: `Authenticating (${this.config.auth.mode})...` });
      if (this.config.auth.reuseSession) {
         authState = await this.sessionMgr.loadState(this.env.SESSION_PATH);
      }
      
      if (!authState) {
        const { context: authCtx, page: authPage } = await this.sessionMgr.newPage();
        try {
          if (this.config.auth.mode === 'manual') {
            await new ManualLoginHandler().login(authPage, this.config.auth);
          } else if (this.config.auth.mode === 'scripted') {
            await new ScriptedLoginHandler().login(authPage, this.config.auth);
          }
          await this.sessionMgr.saveState(authCtx, this.env.SESSION_PATH);
          authState = await this.sessionMgr.loadState(this.env.SESSION_PATH);
        } catch (e: any) {
           console.error(`[Orchestrator] Auth failed:`, e.message);
        } finally {
          await authCtx.close();
        }
      }
    }
    
    if (authState && this.authQueue.length > 0) {
      console.log(`[Orchestrator] Processing ${this.authQueue.length} authenticated URLs`);
      const { context: authCtx } = await this.sessionMgr.newPage(authState);
      
      for (const item of this.authQueue) {
         this.enqueue(item.url, item.depth, true);
      }
      this.authQueue = [];
      await this.queue.onIdle();
      await authCtx.close();
    }
    
    await publicContext.close();
    await this.sessionMgr.close();
    
    const t1 = Date.now();
    const crawlingTime = t1 - t0;
    
    console.log(`[Orchestrator] Waiting for Semantic Enrichment to finish...`);
    this.db.updateCrawlMetadata(crawlId, { currentAction: 'Finishing Semantic Enrichment...' });
    await this.enrichmentQueue.onIdle();
    
    const t2 = Date.now();
    const enrichmentTime = t2 - t1;
    
    console.log(`[Orchestrator] Finalizing Graph`);
    this.db.updateCrawlMetadata(crawlId, { currentAction: 'Finalizing Graph...' });
    const graphBuilder = new GraphBuilder();
    const pages = this.db.getAllPages(crawlId);
    const controls = this.db.getControls(crawlId);
    
    for (const p of pages) graphBuilder.addPage(p);
    for (const c of controls) graphBuilder.addControl(c);
    graphBuilder.resolveNavigatesTo(controls, pages);
    
    for (const e of graphBuilder.getEdges()) {
      this.db.saveEdge({ ...e, crawlId, edgeId: generateId() });
    }
    
    const t3 = Date.now();
    const graphTime = t3 - t2;
    
    meta = {
      ...meta,
      status: 'success',
      completedAt: new Date().toISOString(),
      pagesVisited: this.pagesProcessed,
      pagesFailed: this.pagesFailed,
      controlsExtracted: this.controlsCount,
      currentAction: 'Complete',
      phaseTimes: {
        crawling: crawlingTime,
        enrichment: enrichmentTime,
        graph: graphTime
      }
    };
    
    this.db.updateCrawlMetadata(crawlId, meta);
    console.log(`[Orchestrator] Crawl complete!`);
    
    return meta;
  }
  
  private enqueue(url: string, depth: number, isAuth = false) {
    if (depth > (this.config.maxDepth || 3)) return;
    if (this.visitedUrls.has(url) && !this.config.forceRevisit) return;
    if (this.pagesProcessed + this.authQueue.length + this.queue.size >= (this.config.maxPages || 100)) return;
    
    this.visitedUrls.add(url);
    this.db.addPendingPage(this.currentCrawlId, url, depth, isAuth);
    
    this.queue.add(async () => {
      console.log(`[Crawl] ${isAuth ? 'Auth ' : ''}Visiting: ${url} (Depth: ${depth})`);
      this.db.updateCrawlMetadata(this.currentCrawlId, { currentAction: `Crawling: ${new URL(url).pathname}` });
      const { context, page } = await this.sessionMgr.newPage();
      
      try {
        const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
        const finalUrl = page.url();
        
        if (!isAuth && this.config.auth && this.config.auth.mode !== 'none' && this.config.auth.loginUrl && finalUrl.includes(this.config.auth.loginUrl)) {
           console.log(`[Crawl] Redirected to login. Deferring to auth queue: ${url}`);
           this.authQueue.push({ url, depth });
           return;
        }
        
        const summary = await extractPageSummary(page);
        const pageId = generateId(); // Local page ID
        
        const pageEntity: PageEntity = {
          pageId,
          crawlId: this.currentCrawlId,
          url: finalUrl,
          path: new URL(finalUrl).pathname,
          title: await page.title(),
          authRequired: isAuth,
          depth,
          status: 'success',
          primaryActions: [],
          preconditions: [],
          destructiveActions: [],
          contentSummary: summary.contentSummary,
          crawledAt: new Date().toISOString(),
        };
        
        if (this.config.scanType !== 'Pages Only') {
          const extractedControls = await this.domExtractor.extract(page);
          this.controlsCount += extractedControls.length;
          
          this.db.savePage(pageEntity);
          for (const ctrl of extractedControls) {
            this.db.saveControl({
              ...ctrl,
              pageId,
              crawlId: this.currentCrawlId,
            });
          }
        } else {
          this.db.savePage(pageEntity);
        }

        if (this.config.useLlm !== false) {
          // Parallel Enrichment Stream
          this.enrichmentQueue.add(async () => {
            this.db.updateCrawlMetadata(this.currentCrawlId, { currentAction: `Enriching: ${pageEntity.path} | C: ${this.queue.size} E: ${this.enrichmentQueue.size}` });
            const controls = this.db.getControls(this.currentCrawlId, pageEntity.pageId);
            const enriched = await this.enricher.enrichPage(pageEntity, controls);
            if (Object.keys(enriched).length > 0) {
              this.db.updatePage(pageEntity.pageId, enriched);
            }
          });
        }
        
        const links = await this.discovery.extractLinks(page, finalUrl, this.config);
        for (const link of links) {
          this.enqueue(link, depth + 1, isAuth);
        }
        
        this.pagesProcessed++;
      } catch (e: any) {
        console.error(`[Crawl] Failed ${url}: ${e.message}`);
        this.pagesFailed++;
        const meta = this.db.getCrawl(this.currentCrawlId);
        if (meta) {
          const failedPages = [...(meta.failedPages || []), `[${new Date().toISOString()}] Failed to crawl ${url}: ${e.message}`];
          this.db.updateCrawlMetadata(this.currentCrawlId, { failedPages });
        }
      } finally {
        await context.close();
        this.db.updateCrawlMetadata(this.currentCrawlId, { 
          pagesVisited: this.pagesProcessed, 
          pagesFailed: this.pagesFailed, 
          controlsExtracted: this.controlsCount 
        });
      }
    });
  }
}
