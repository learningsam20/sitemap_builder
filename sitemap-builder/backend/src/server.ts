import Fastify from 'fastify';
import cors from '@fastify/cors';
import staticPlugin from '@fastify/static';
import path from 'path';
import { fileURLToPath } from 'url';
import { Env, loadEnv } from './config/env.js';
import { SQLiteStorageBackend } from './storage/sqlite.js';
import { SiteMapDiffer } from './diff/differ.js';
import { QueryEngine } from './search/query.js';
import { GraphBuilder } from './graph/builder.js';
import { generateId } from './utils.js';
import { loadCrawlConfig } from './config/crawl.js';
import { createLLMProvider } from './llm/factory.js';
import { CrawlOrchestrator } from './crawler/orchestrator.js';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function startServer(env: Env) {
  const fastify = Fastify({ logger: { level: env.LOG_LEVEL || 'info' } });
  
  await fastify.register(cors, { origin: '*' });
  
  // Serve frontend if built
  const frontendPath = path.join(__dirname, '../../frontend/dist');
  await fastify.register(staticPlugin, {
    root: frontendPath,
    prefix: '/',
  });
  
  const db = new SQLiteStorageBackend(env.DB_PATH);
  
  // Cleanup orphaned crawls
  const allCrawls = db.getAllCrawls();
  for (const c of allCrawls) {
    if (c.status === 'running') {
      db.updateCrawlMetadata(c.crawlId, { 
        status: 'failed', 
        failedPages: [...(c.failedPages || []), 'Server restarted unexpectedly during crawl.'],
        currentAction: 'Aborted due to server restart'
      });
    }
  }

  const qe = new QueryEngine(db);

  // API Routes
  fastify.get('/api/crawls', async (request, reply) => {
    return db.getAllCrawls();
  });

  fastify.get('/api/crawls/:id', async (request, reply) => {
    const { id } = request.params as any;
    const crawl = db.getCrawl(id);
    if (!crawl) return reply.code(404).send({ error: 'Not found' });
    return crawl;
  });

  fastify.delete('/api/crawls/:id', async (request, reply) => {
    const { id } = request.params as any;
    db.deleteCrawl(id);
    return { success: true };
  });

  fastify.post('/api/crawls', async (request, reply) => {
    const { seedUrl, authMode, maxDepth, maxPages, scanType, useLlm } = request.body as any;
    const crawlId = generateId();
    
      let llmModel = 'unknown';
      if (env.LLM_PROVIDER === 'ollama') llmModel = env.OLLAMA_MODEL;
      if (env.LLM_PROVIDER === 'openai') llmModel = env.OPENAI_MODEL;
      if (env.LLM_PROVIDER === 'azure-foundry') llmModel = env.AZURE_FOUNDRY_MODEL;
      if (env.LLM_PROVIDER === 'google') llmModel = env.GOOGLE_MODEL;

      db.saveCrawlMetadata({
        crawlId,
        seedUrl,
        startedAt: new Date().toISOString(),
        status: 'running',
        pagesVisited: 0,
        pagesFailed: 0,
        pagesSkipped: 0,
        controlsExtracted: 0,
        authMode: authMode || 'none',
        llmProvider: env.LLM_PROVIDER,
        llmModel: 'unknown',
        configHash: 'hash',
        scanType: scanType || 'Pages and Controls',
        useLlm: useLlm !== false,
        failedPages: [],
        currentAction: 'Starting crawl...',
        maxPages: maxPages || 100
      });

    const config = loadCrawlConfig(undefined, {
      seedUrl,
      auth: { mode: authMode || 'none' } as any,
      maxDepth,
      maxPages,
      scanType: scanType || 'Pages and Controls',
      useLlm: useLlm !== false
    });
    
    const provider = createLLMProvider(env);
    
    // Start crawl in background
    setTimeout(async () => {
      try {
        const orchestrator = new CrawlOrchestrator(config, env, db, provider);
        await orchestrator.crawl(crawlId);
      } catch (err) {
        fastify.log.error(err);
        const meta = db.getCrawl(crawlId);
        if (meta) {
          const failedPages = [...(meta.failedPages || []), `[${new Date().toISOString()}] ${(err as Error).message || String(err)}`];
          db.saveCrawlMetadata({ ...meta, status: 'failed', completedAt: new Date().toISOString(), failedPages });
        }
      }
    }, 0);

    return { crawlId };
  });

  fastify.post('/api/crawls/:id/resume', async (request, reply) => {
    const { id } = request.params as any;
    const existing = db.getCrawl(id);
    if (!existing) return reply.code(404).send({ error: 'Crawl not found' });
    if (existing.status !== 'failed') return reply.code(400).send({ error: 'Only failed crawls can be resumed' });

    const config = loadCrawlConfig(undefined, {
      seedUrl: existing.seedUrl,
      auth: { mode: existing.authMode || 'none' } as any,
      maxPages: existing.maxPages || 100,
      scanType: existing.scanType || 'Pages and Controls',
      useLlm: existing.useLlm !== false
    });
    
    const provider = createLLMProvider(env);
    
    setTimeout(async () => {
      try {
        const orchestrator = new CrawlOrchestrator(config, env, db, provider);
        await orchestrator.crawl(id, true); // isResume = true
      } catch (err) {
        fastify.log.error(err);
        const meta = db.getCrawl(id);
        if (meta) {
          const failedPages = [...(meta.failedPages || []), `[${new Date().toISOString()}] ${(err as Error).message || String(err)}`];
          db.saveCrawlMetadata({ ...meta, status: 'failed', completedAt: new Date().toISOString(), failedPages });
        }
      }
    }, 0);

    return { success: true };
  });

  fastify.get('/api/settings', async (request, reply) => {
    return {
      LLM_PROVIDER: env.LLM_PROVIDER,
      OLLAMA_BASE_URL: env.OLLAMA_BASE_URL,
      OLLAMA_MODEL: env.OLLAMA_MODEL,
      OPENAI_MODEL: env.OPENAI_MODEL,
      OPENAI_BASE_URL: env.OPENAI_BASE_URL,
      AZURE_OPENAI_ENDPOINT: env.AZURE_OPENAI_ENDPOINT,
      AZURE_OPENAI_DEPLOYMENT: env.AZURE_OPENAI_DEPLOYMENT,
      AZURE_FOUNDRY_PROJECT_ENDPOINT: env.AZURE_FOUNDRY_PROJECT_ENDPOINT,
      AZURE_FOUNDRY_MODEL: env.AZURE_FOUNDRY_MODEL,
      GOOGLE_MODEL: env.GOOGLE_MODEL,
      WEBLLM_MODEL: env.WEBLLM_MODEL,
      hasOpenAIKey: !!env.OPENAI_API_KEY,
      hasAzureOpenAIKey: !!env.AZURE_OPENAI_API_KEY,
      hasGoogleKey: !!env.GOOGLE_API_KEY,
      ENRICHMENT_CONCURRENCY: String(env.ENRICHMENT_CONCURRENCY),
    };
  });

  fastify.post('/api/settings', async (request, reply) => {
    const updates = request.body as Record<string, string>;
    const envPath = path.join(__dirname, '../../.env');
    
    // Read existing
    let envContent = '';
    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, 'utf-8');
    }
    
    // Parse to lines
    const lines = envContent.split('\n');
    const newLines: string[] = [];
    const updatedKeys = new Set<string>();
    
    for (const line of lines) {
      if (!line.trim() || line.startsWith('#')) {
        newLines.push(line);
        continue;
      }
      const match = line.match(/^([^=]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        if (updates.hasOwnProperty(key)) {
          // If the update is "**********" (masked), don't overwrite the actual key
          if (updates[key] !== '**********') {
            newLines.push(`${key}=${updates[key]}`);
          } else {
            newLines.push(line);
          }
          updatedKeys.add(key);
        } else {
          newLines.push(line);
        }
      } else {
        newLines.push(line);
      }
    }
    
    for (const [key, value] of Object.entries(updates)) {
      if (!updatedKeys.has(key) && value !== '**********') {
        newLines.push(`${key}=${value}`);
      }
      if (value !== '**********') {
        process.env[key] = value;
      }
    }
    
    fs.writeFileSync(envPath, newLines.join('\n'));
    
    // Refresh env in memory
    Object.assign(env, loadEnv());
    
    return { success: true };
  });

  fastify.get('/api/crawls/:id/pages', async (request, reply) => {
    const { id } = request.params as any;
    return qe.findPages(id, request.query as any);
  });

  fastify.get('/api/crawls/:id/pages/:pageId', async (request, reply) => {
    const { id, pageId } = request.params as any;
    const page = db.getPageById(pageId);
    if (!page) return reply.code(404).send({ error: 'Not found' });
    const controls = db.getControls(id, pageId);
    return { ...page, controls };
  });

  fastify.get('/api/crawls/:id/graph', async (request, reply) => {
    const { id } = request.params as any;
    const gb = new GraphBuilder();
    const pages = db.getAllPages(id);
    const controls = db.getControls(id);
    pages.forEach(p => gb.addPage(p));
    controls.forEach(c => gb.addControl(c));
    gb.resolveNavigatesTo(controls, pages);
    
    const exportGraph = gb.serialize() as any;
    const nodes: any[] = [];
    const edges: any[] = [];
    
    // Convert to cytoscape format
    exportGraph.nodes.forEach((n: any) => {
      nodes.push({ data: { id: n.key, type: n.attributes.type, label: n.attributes.label, ...n.attributes } });
    });
    exportGraph.edges.forEach((e: any) => {
      edges.push({ data: { id: e.key, source: e.source, target: e.target, type: e.attributes.type } });
    });
    
    return { nodes, edges };
  });

  fastify.get('/api/crawls/:id/path', async (request, reply) => {
    const { id } = request.params as any;
    const { from, to } = request.query as any;
    const gb = new GraphBuilder();
    const pages = db.getAllPages(id);
    const controls = db.getControls(id);
    pages.forEach(p => gb.addPage(p));
    controls.forEach(c => gb.addControl(c));
    gb.resolveNavigatesTo(controls, pages);
    
    return gb.findShortestPath(from, to);
  });

  fastify.get('/api/search/:id', async (request, reply) => {
    const { id } = request.params as any;
    const { q } = request.query as any;
    return qe.searchAll(id, q);
  });

  fastify.get('/api/diff', async (request, reply) => {
    const { a, b } = request.query as any;
    const differ = new SiteMapDiffer();
    return differ.diff(a, b, db);
  });
  
  // Catchall for SPA routing
  fastify.setNotFoundHandler((req, reply) => {
    reply.sendFile('index.html');
  });

  try {
    await fastify.listen({ port: env.UI_PORT, host: env.UI_HOST });
    console.log(`[Server] Running on http://${env.UI_HOST}:${env.UI_PORT}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

// Auto-start if run directly
if (process.argv[1] && (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'))) {
  startServer(loadEnv());
}
