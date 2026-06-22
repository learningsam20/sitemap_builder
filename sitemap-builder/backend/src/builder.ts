import { CrawlConfig, loadCrawlConfig } from './config/crawl.js';
import { Env, loadEnv } from './config/env.js';
import { SQLiteStorageBackend } from './storage/sqlite.js';
import { createLLMProvider } from './llm/factory.js';
import { CrawlOrchestrator } from './crawler/orchestrator.js';
import { generateId } from './utils.js';
import { QueryEngine } from './search/query.js';
import { SiteMapDiffer } from './diff/differ.js';
import { JSONExporter } from './export/json.js';
import { DOTExporter } from './export/dot.js';
import { JSONLExporter } from './export/jsonl.js';
import { GraphBuilder } from './graph/builder.js';

export class SiteMapBuilder {
  private config: CrawlConfig;
  private env: Env;
  private db: SQLiteStorageBackend;
  
  constructor(options?: { configPath?: string, envPath?: string, overrides?: Partial<CrawlConfig> }) {
    this.env = loadEnv(options?.envPath);
    this.config = loadCrawlConfig(options?.configPath, options?.overrides);
    this.db = new SQLiteStorageBackend(this.env.DB_PATH);
  }

  async build() {
    const provider = createLLMProvider(this.env);
    
    if (this.env.LLM_PROVIDER !== 'none') {
      const avail = await provider.isAvailable();
      if (!avail) throw new Error(`LLM Provider ${this.env.LLM_PROVIDER} is not available.`);
    }

    const crawlId = generateId();
    const orchestrator = new CrawlOrchestrator(this.config, this.env, this.db, provider);
    const meta = await orchestrator.crawl(crawlId);
    
    const qe = new QueryEngine(this.db);
    const gb = new GraphBuilder();
    const pages = this.db.getAllPages(crawlId);
    const controls = this.db.getControls(crawlId);
    pages.forEach(p => gb.addPage(p));
    controls.forEach(c => gb.addControl(c));
    gb.resolveNavigatesTo(controls, pages);
    
    return {
      crawlId,
      metadata: meta,
      getPage: (url: string) => qe.getPage(crawlId, url),
      findPages: (opts: any) => qe.findPages(crawlId, opts),
      findControls: (opts: any) => qe.findControls(crawlId, opts),
      shortestPath: (fromUrl: string, toUrl: string) => gb.findShortestPath(`page:${qe.getPage(crawlId, fromUrl)?.pageId}`, `page:${qe.getPage(crawlId, toUrl)?.pageId}`),
      diff: (otherCrawlId: string) => new SiteMapDiffer().diff(otherCrawlId, crawlId, this.db),
      export: async (dir: string) => {
         await new JSONExporter().export(crawlId, this.db, dir);
         await new DOTExporter().export(crawlId, this.db, gb.serialize(), dir);
         await new JSONLExporter().export(crawlId, this.db, dir);
      }
    };
  }
}
