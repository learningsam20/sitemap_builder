# SiteMap Builder

An automation-memory layer for web applications. Crawls authenticated web apps, extracts pages, controls, and navigation graphs, and enriches results with LLM-powered semantic summaries — all queryable by downstream agents and humans alike.

## Features

- 🕷️ **Smart Crawler** — Playwright-powered crawl with manual or scripted login support
- 🤖 **Multi-Provider LLM** — Ollama, OpenAI, Azure OpenAI, Azure AI Foundry, Google Gemini
- 🧠 **WebLLM Chat** — On-device Phi-4/Gemma inference in the browser (zero API calls)
- 📊 **Graph Visualization** — Interactive Cytoscape.js graph of your app's navigation structure  
- 🔍 **Full-Text Search** — SQLite FTS5 search across pages and controls
- 🔄 **Incremental Updates** — Re-crawl only changed pages using ETag/Last-Modified detection
- 📈 **Diff & History** — Track UI changes between crawl snapshots
- 📤 **Multi-Format Export** — JSON, DOT (Graphviz), JSONL for embedding pipelines

## Quick Start

### Prerequisites
- Node.js 20+
- Playwright browsers: `npx playwright install chromium`
- (Optional) Ollama: https://ollama.com — `ollama run qwen3:8b`

### 1. Clone and install

```bash
git clone <repo>
cd sitemap-builder

# Install backend
cd backend && npm install

# Install frontend  
cd ../frontend && npm install
```

### 2. Configure

```bash
cp .env.example .env
# Edit .env with your settings (LLM provider, etc.)
```

### 3. Run the UI server

```bash
# Terminal 1: Backend API server
cd backend && npm run dev

# Terminal 2: Frontend dev server
cd frontend && npm run dev
# Open http://localhost:5173
```

### 4. Or use the CLI

```bash
cd backend

# Crawl a website (LLM_PROVIDER=none for fast crawl without enrichment)
npm run cli -- crawl https://example.com

# With manual login
npm run cli -- crawl https://app.example.com --manual-login

# With scripted login from config
npm run cli -- crawl https://app.example.com --config ./config.yaml

# Open the web UI
npm run cli -- ui
```

## LLM Provider Setup

Set `LLM_PROVIDER` in `.env` and the corresponding credentials:

| Provider | Setup |
|---|---|
| `ollama` | Install Ollama, run `ollama run qwen3:8b` |
| `openai` | Set `OPENAI_API_KEY` |
| `azure-openai` | Set `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT` |
| `azure-foundry` | Set `AZURE_FOUNDRY_PROJECT_ENDPOINT`, run `az login` |
| `google` | Set `GOOGLE_API_KEY` from aistudio.google.com |
| `none` | Skip enrichment, crawl only |

Switch providers by changing `LLM_PROVIDER=` in `.env` — no code changes needed.

## Config File (config.yaml)

```yaml
seedUrl: https://example.com
allowedDomains:
  - example.com
crawl:
  maxDepth: 5
  maxPages: 200
  concurrency: 3
auth:
  mode: manual   # or scripted
  successSelector: nav.sidebar
  steps:          # used when mode: scripted
    - action: fill
      selector: "input[name='email']"
      value: user@example.com
    - action: fill
      selector: "input[name='password']"
      value: your-password
    - action: click
      selector: "button[type='submit']"
    - action: waitForURL
      value: /dashboard
```

## Architecture

```
sitemap-builder/
  backend/     Node.js + TypeScript + Fastify
               Playwright crawling, SQLite storage, LLM enrichment, REST API
  frontend/    React + Vite + TypeScript
               Cytoscape.js graph, WebLLM chat, history, diff views
  .env         All secrets and configuration
```

## CLI Reference

```bash
sitemap-builder crawl <url> [--manual-login] [--config <path>] [--max-depth N] [--max-pages N]
sitemap-builder update --crawl-id <id> [--url <url>] [--depth N]
sitemap-builder export --crawl-id <id> [--format json|dot|jsonl] [--output <dir>]
sitemap-builder search --crawl-id <id> --query <text>
sitemap-builder diff --a <crawlIdA> --b <crawlIdB>
sitemap-builder history
sitemap-builder ui [--port N]
sitemap-builder check-provider
```

## Data Outputs

| File | Description |
|---|---|
| `sitemap.json` | Full hierarchical page + control map |
| `graph.json` | Graphology format for programmatic use |
| `graph.dot` | Graphviz DOT for visual rendering |
| `controls.jsonl` | One control per line, ready for embedding |
| `crawl_metadata.json` | Crawl stats and configuration |
| `diff.json` | Structured diff between two snapshots |
