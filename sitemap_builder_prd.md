# Product Requirements Document (PRD)
# SiteMap Builder for CUA Automation
# Version 2.0 — Node.js + WebLLM + Multi-Provider + Web UI

---

## Overview

This document defines a library and web application that generates a login-aware, automation-ready sitemap for web applications. The output is designed to help a Computer Use Agent (CUA) understand page structure, available controls, navigational paths, and high-level functionality so later automation can rely on a persistent site model instead of rediscovering the UI every time.

The system ships as a **Node.js package** with:
- A **CLI** for running crawls and querying results.
- A **local web server** exposing a browser-based UI for history, graph visualization, search, and diff.
- A **JavaScript/TypeScript API** for programmatic use in Node.js automation pipelines.
- An **LLM abstraction layer** supporting multiple providers configured via `.env`, including Ollama, OpenAI, Azure OpenAI, Azure AI Foundry, and Google Gemini.
- A **browser-side WebLLM runtime** so the UI can run on-device inference (Phi-4, Gemma) without any external API calls.

The library is intended for local-first and self-hosted usage. It works especially well for authenticated SaaS apps, internal tools, dashboards, admin panels, and multi-step web workflows.

---

## Technology Decision: Node.js

The full system is implemented in **Node.js (TypeScript)**. This is feasible because:

| Capability | Node.js Solution |
|---|---|
| Browser automation | `playwright` (Node.js is the primary Playwright runtime) |
| Async crawl orchestration | Native `async/await` + `p-queue` for concurrency |
| Schema validation | `zod` (TypeScript-first, equivalent to Pydantic) |
| Graph (in-memory) | `graphology` (NetworkX equivalent for JS) |
| Graph visualization | `cytoscape.js` in the browser UI |
| SQLite storage | `better-sqlite3` (sync) with FTS5 |
| CLI | `commander.js` |
| Web UI server | `fastify` serving static HTML/CSS/JS |
| LLM providers | Per-provider SDK (`openai`, `@azure/openai`, `@azure/ai-projects`, `@google/generative-ai`) |
| Browser-side LLM | `@mlc-ai/web-llm` via WebGPU (Phi-4, Gemma) |
| Config | `dotenv` reading `.env` file |
| Type checking | TypeScript `strict` mode |

Python is **not required** for v1. All capabilities are achievable in Node.js.

---

## Product Goal

Build a Node.js package that can:
- Accept a website entry point (URL string or config file).
- Crawl public pages without authentication, collecting page metadata and interactive controls.
- Pause for manual login in a headed browser, or execute a scripted login sequence.
- Continue crawling authenticated pages using the captured session state.
- Extract a structured map of pages, controls, actions, and page purpose.
- Use a configurable LLM provider (local or cloud) to semantically enrich the sitemap.
- Build a directed graph representation of the application's navigational and interaction structure.
- Persist results to SQLite with versioned snapshots for diffing and incremental updates.
- Serve a local web UI for history browsing, interactive graph visualization, and on-device LLM queries via WebLLM.
- Export machine-readable artifacts (JSON, DOT, JSONL) consumable by a CUA or browser automation agent.

---

## Problem Statement

Current browser agents often discover the UI repeatedly during every run. That increases latency, token usage, and failure risk in multi-step automations. Traditional sitemap generators focus on URLs and links, but they do not capture the interactive structure of the application: forms, buttons, dropdowns, tabs, search boxes, modals, and user flows.

The missing layer is a reusable semantic map of the product UI. This library fills that gap by producing a persistent, searchable, and automation-oriented representation of a website.

**Concrete pain points this library solves:**
- An automation agent visiting `/billing` cannot know what buttons are present without re-rendering the page.
- A QA team has no machine-readable record of which forms exist and which fields they contain.
- After a product update, there is no automated way to know which controls changed, appeared, or disappeared.
- An agent attempting a multi-step workflow has no pre-built path — it must rediscover navigation at runtime.
- Enriching crawl results with LLM requires expensive cloud API calls every time — with WebLLM, this can run fully on-device.

---

## Users

### Primary Users

| User | Primary Need |
|---|---|
| Automation engineers building browser agents | A pre-built model of the app so agents can look up page structure instead of re-crawling |
| AI engineers building CUA-style systems | Stable selectors, bounding boxes, and semantic labels per control |
| QA teams mapping application flows | A navigational graph showing all reachable pages and interaction paths |
| Developers documenting internal tools | Human-readable and machine-readable output of all pages and controls |
| Researchers building reusable web interaction corpora | Exportable structured datasets of page-control relationships |

### User Stories

- As an automation engineer, I want to call `result.findControls({ query: "submit report" })` so that my agent can find the relevant button without knowing its selector in advance.
- As a QA engineer, I want to run a diff between two crawl snapshots so I know which controls changed after a deployment.
- As an AI engineer, I want to retrieve the shortest interaction path between two pages so my agent can navigate efficiently.
- As a developer, I want to open a browser UI, see all my past crawls, and click into a visual graph of any site.
- As a privacy-conscious user, I want to use WebLLM so that page content never leaves my machine.

---

## Use Cases

### Use Case 1: Manual Login Mapping

**Actor:** Developer running the library locally.

**Steps:**
1. User runs `sitemap-builder crawl https://app.example.com --manual-login`.
2. A headed Chromium browser opens and navigates to the URL.
3. The library waits (default 300s, configurable) for a success condition — either a URL pattern or a DOM element matching `AUTH_SUCCESS_SELECTOR`.
4. Once detected, serializes cookies and `localStorage`/`sessionStorage` to `./artifacts/session.json`.
5. Reopens a browser context with the saved state and begins the authenticated crawl.
6. All authenticated pages discovered are added to the sitemap graph.

---

### Use Case 2: Programmatic Login Mapping

**Actor:** CI pipeline or scheduled automation.

**Steps:**
1. User provides `AUTH_MODE=scripted` and login steps in config.
2. The library opens a headless browser and executes each step in sequence.
3. On success, session state is saved to disk.
4. The authenticated crawl begins automatically.

---

### Use Case 3: Agent Context Lookup

**Actor:** A downstream CUA querying the stored sitemap at runtime.

**Queries the sitemap must answer:**
- What can be done on `/dashboard`? → Returns `page.functionalitySummary` and `page.primaryActions`.
- Which control likely submits a report? → Returns controls with `normalizedAction: "submit_form"` near "report".
- Which page contains user management? → FTS5 search on `functionalitySummary`.
- What is the shortest path from `/` to `/settings/billing`? → Graph shortest path query.

---

### Use Case 4: UI Change Tracking

**Actor:** QA engineer comparing two crawl snapshots.

**Steps:**
1. Run crawl → snapshot A.
2. Deploy product update.
3. Run crawl → snapshot B.
4. Open UI or run `sitemap-builder diff --a <crawl_id_a> --b <crawl_id_b>`.
5. View added/removed/changed pages and controls.

---

### Use Case 5: Graph Visualization

**Actor:** Developer wanting to understand app structure.

**Steps:**
1. Run `sitemap-builder ui` to start the local web server.
2. Open `http://localhost:3000` in browser.
3. Select a crawl from the History panel.
4. View the interactive Cytoscape.js graph: pages as nodes, links and controls as edges.
5. Click a page node to see its controls, purpose, and primary actions in a side panel.
6. Use the WebLLM chat panel to ask questions about the sitemap on-device.

---

### Use Case 6: Incremental Update

**Actor:** Developer who already has a crawl and wants to refresh specific pages.

**Steps:**
1. Run `sitemap-builder update --crawl-id <id> --url https://app.example.com/settings`.
2. The library re-crawls only the specified URL (and optionally its subtree).
3. New page/control data is merged into the existing snapshot.
4. Changed controls are flagged with `updatedAt` timestamp.
5. A lightweight diff is generated and stored.

---

## In Scope

- Website crawling from one or more seed URLs.
- Public-only crawl mode (no authentication).
- Manual login mode (headed browser, user completes login).
- Programmatic login mode (scripted Playwright steps from config).
- Session preservation and reuse after login.
- Extraction of page metadata: URL, title, canonical URL, auth-required flag, depth.
- Extraction of interactive controls with selectors, labels, bounding boxes, and state.
- Multi-provider LLM support configured via `.env`.
- Browser-side on-device LLM via WebLLM (Phi-4, Gemma) in the web UI.
- Semantic labeling of controls and page purpose.
- Sitemap graph generation (graphology DiGraph).
- Export in `sitemap.json`, `graph.json`, `graph.dot`, and `controls.jsonl`.
- Local web server with browser-based UI.
- Interactive graph visualization (Cytoscape.js).
- Crawl history view.
- Incremental update (re-crawl and merge specific pages or subtrees).
- Versioned snapshots and diff.
- Resumable crawls.
- CLI (commander.js).
- TypeScript API.
- Config via `.env` and `config.yaml`.

---

## Out of Scope for v1

- Native mobile app mapping (iOS, Android).
- CAPTCHA solving or Cloudflare bypass.
- Full robotic process execution.
- Visual replay engine.
- Cloud-hosted or managed service.
- Complex anti-bot fingerprint bypassing.
- Accessibility certification.
- Real-time streaming crawl output to UI (progress via polling in v1).

---

## Core Functional Requirements

### FR1: Configuration and Environment

#### FR1.1: .env Configuration

The system shall read configuration from a `.env` file in the project root. All LLM provider credentials and selection are set here. The following variables are supported:

```env
# ── LLM Provider Selection ──────────────────────────────────────────
# Options: ollama | openai | azure-openai | azure-foundry | google | webllm
LLM_PROVIDER=ollama

# ── Ollama (local) ──────────────────────────────────────────────────
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen3:8b

# ── OpenAI ──────────────────────────────────────────────────────────
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1   # Override for proxies or local OpenAI-compat

# ── Azure OpenAI ────────────────────────────────────────────────────
AZURE_OPENAI_API_KEY=...
AZURE_OPENAI_ENDPOINT=https://<your-resource>.openai.azure.com
AZURE_OPENAI_DEPLOYMENT=gpt-4o
AZURE_OPENAI_API_VERSION=2025-01-01-preview

# ── Azure AI Foundry ────────────────────────────────────────────────
AZURE_FOUNDRY_PROJECT_ENDPOINT=https://<project>.services.ai.azure.com/api/projects/<id>
AZURE_FOUNDRY_MODEL=Phi-4
# Authentication uses DefaultAzureCredential (env vars, managed identity, CLI login)

# ── Google Gemini ───────────────────────────────────────────────────
GOOGLE_API_KEY=...
GOOGLE_MODEL=gemini-2.0-flash

# ── WebLLM (browser-side only, no server credentials needed) ────────
# Model loaded in browser via WebGPU. Used in the UI chat panel only.
WEBLLM_MODEL=Phi-4-mini-instruct-q4f16_1-MLC

# ── Crawl Defaults ──────────────────────────────────────────────────
LLM_CACHE_TTL_HOURS=72
LLM_TEMPERATURE=0

# ── Server ──────────────────────────────────────────────────────────
UI_PORT=3000
UI_HOST=localhost

# ── Storage ─────────────────────────────────────────────────────────
DB_PATH=./artifacts/site_map.db
SESSION_PATH=./artifacts/session.json
```

#### FR1.2: Config File (config.yaml)

In addition to `.env`, users may provide a `config.yaml` for crawl-specific settings (seed URL, auth steps, allowed domains, extraction options). The `.env` file controls LLM provider and infrastructure. The `config.yaml` controls crawl behavior.

#### FR1.3: Validation

- Parse `.env` with `dotenv` on startup.
- Validate all values against a `zod` schema.
- If `LLM_PROVIDER` is set but required credentials for that provider are missing, throw a descriptive `ConfigError` listing the missing variables before any crawl begins.
- Log the active provider and model (not the API key) on startup at `INFO` level.

#### FR1.4: Multiple Simultaneous Providers

- The system shall support using **different providers for different tasks** via separate env-var groups. For example: `PAGE_SUMMARY_PROVIDER=google` and `CONTROL_NORMALIZE_PROVIDER=ollama`. If not split, both tasks use `LLM_PROVIDER`.

---

### FR2: LLM Provider Abstraction

#### FR2.1: LLMProvider Interface

Define a TypeScript interface:

```typescript
interface LLMProvider {
  name: string;
  model: string;
  complete(prompt: string, system: string, options?: CompletionOptions): Promise<string>;
  isAvailable(): Promise<boolean>;
}

interface CompletionOptions {
  temperature?: number;       // default: 0
  maxTokens?: number;         // default: 1024
  responseFormat?: "text" | "json_object";
}
```

#### FR2.2: OllamaProvider

- Call `POST http://{OLLAMA_BASE_URL}/api/generate` with `model`, `prompt`, `system`, `stream: false`, `format: "json"` when JSON is requested.
- `isAvailable()`: call `GET /api/tags` and check the configured model is in the list.
- Implement with `fetch` (no external HTTP library needed).

#### FR2.3: OpenAIProvider

- Use the `openai` npm package.
- Initialize with `OPENAI_API_KEY` and `OPENAI_BASE_URL` (supports OpenAI-compatible endpoints).
- Call `client.chat.completions.create()` with `response_format: { type: "json_object" }` when JSON is requested.
- `isAvailable()`: call `client.models.list()` and verify the model exists.

#### FR2.4: AzureOpenAIProvider

- Use the `@azure/openai` npm package (`AzureOpenAI` client).
- Initialize with `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_DEPLOYMENT`, `AZURE_OPENAI_API_VERSION`.
- API shape is identical to OpenAI; use the same completion call.
- `isAvailable()`: attempt a minimal completion and return `true` on success.

#### FR2.5: AzureFoundryProvider

- Use the `@azure/ai-projects` npm package.
- Initialize with `AZURE_FOUNDRY_PROJECT_ENDPOINT` and `DefaultAzureCredential` from `@azure/identity`.
- Call `project.getOpenAIClient()` to get an OpenAI-compatible client, then use standard chat completions.
- `AZURE_FOUNDRY_MODEL` names the deployed model (e.g., `Phi-4`, `gpt-4o`).
- `isAvailable()`: call `project.deployments.list()` and check model exists.

#### FR2.6: GoogleProvider

- Use the `@google/generative-ai` npm package.
- Initialize with `GOOGLE_API_KEY` and `GOOGLE_MODEL`.
- Call `model.generateContent(prompt)` with a JSON schema hint via `generationConfig.responseMimeType: "application/json"`.
- `isAvailable()`: call `listModels()` and verify model exists.

#### FR2.7: WebLLMProvider (Browser-side only)

- Implemented in the browser UI JavaScript bundle, not in the Node.js crawler.
- Use `@mlc-ai/web-llm` package.
- Load model specified by `WEBLLM_MODEL` env var (passed to the frontend as a build-time config).
- Call `engine.chat.completions.create()` — same OpenAI-compatible API.
- Show a model download progress bar on first load (WebLLM caches models in browser cache storage).
- The WebLLM provider is **only** used in the browser chat panel. Crawler-side enrichment uses one of the server-side providers (FR2.2-FR2.6).

#### FR2.8: Provider Factory

```typescript
// src/llm/factory.ts
function createLLMProvider(env: Env): LLMProvider {
  switch (env.LLM_PROVIDER) {
    case "ollama":        return new OllamaProvider(env);
    case "openai":        return new OpenAIProvider(env);
    case "azure-openai":  return new AzureOpenAIProvider(env);
    case "azure-foundry": return new AzureFoundryProvider(env);
    case "google":        return new GoogleProvider(env);
    default: throw new ConfigError(`Unknown LLM_PROVIDER: ${env.LLM_PROVIDER}`);
  }
}
```

#### FR2.9: LLM Fallback Chain

- If `LLM_PROVIDER_FALLBACK` is set in `.env`, attempt the primary provider first. On failure (network error, quota exceeded), fall back to the fallback provider.
- Log each fallback attempt at `WARN` level.

---

### FR3: URL Intake and Crawl Configuration

- **FR3.1** Accept `seedUrl` as a validated URL string or array of URLs.
- **FR3.2** `allowedDomains` (string[]): If empty, defaults to the domain of `seedUrl`. The crawler must not leave the allowed domain set.
- **FR3.3** `deniedUrlPatterns` (RegExp[]): URLs matching any pattern are skipped.
- **FR3.4** `maxDepth` (number, default=3): Pages deeper than this from the seed URL are not crawled.
- **FR3.5** `maxPages` (number, default=100): The crawl halts after this many pages.
- **FR3.6** `concurrency` (number, default=1, max=5): Parallel Playwright page contexts via `p-queue`.
- **FR3.7** `authMode` (enum: `none` | `manual` | `scripted`).
- **FR3.8** `includeQueryParams` (boolean, default=false): Strip query params before deduplication.
- **FR3.9** Config loaded from `config.yaml` via `js-yaml`, validated by `zod`.

---

### FR4: Public and Authenticated Crawl

#### FR4.1: Public Crawl

For each page visited before authentication:
- Record final resolved URL, page title, `<link rel="canonical">` href.
- Record all outgoing `<a href>` links within `allowedDomains`.
- Capture a reduced semantic DOM: headings (`h1`-`h4`) and landmark regions.
- Optionally capture a full-page screenshot if `export.screenshots: true`.
- Mark each page `authRequired: false`.
- If a page redirects to the login URL, defer it to the authenticated queue.

#### FR4.2: Authentication Handoff

**Manual Login:**
- Open Playwright in headed mode.
- Poll every 2s for: current URL contains `AUTH_SUCCESS_URL_CONTAINS`, or element `AUTH_SUCCESS_SELECTOR` is visible.
- Timeout after `AUTH_TIMEOUT_SECONDS` (default: 300). Raise `LoginTimeoutError`.
- On success, serialize cookies and storage state to `SESSION_PATH` with file permissions `0600`.

**Scripted Login:**
- Open Playwright in headless mode.
- Execute `auth.steps[]` array in sequence. Each step: `{ action, selector?, value?, timeoutMs? }`.
- Actions: `navigate`, `fill`, `click`, `waitForSelector`, `waitForURL`, `pressKey`, `waitSeconds`.
- On any step failure: raise `LoginStepError` with step index and selector.
- Support `AUTH_MFA_PAUSE=true` to switch to headed mode mid-sequence for MFA.

**Session Reuse:**
- If `SESSION_PATH` exists and `AUTH_REUSE_SESSION=true`, load session and validate by checking success condition.
- If validation fails, re-run login flow.

#### FR4.3: Authenticated Crawl

- Initialize new Playwright context with saved session state.
- Process deferred authenticated URL queue.
- Mark all pages `authRequired: true`.
- Handle session expiry (detect login redirect mid-crawl, retry once after restoring session).

---

### FR5: Control Extraction

#### FR5.1: Elements to Extract

| Control Type | Selectors |
|---|---|
| Link | `a[href]` |
| Button | `button`, `input[type="button"]`, `input[type="submit"]`, `input[type="reset"]`, `[role="button"]` |
| Text input | `input[type="text"]`, `input[type="search"]`, `input[type="email"]`, `input[type="url"]`, `input[type="number"]`, `input[type="tel"]` |
| Password field | `input[type="password"]` |
| Checkbox | `input[type="checkbox"]`, `[role="checkbox"]` |
| Radio button | `input[type="radio"]`, `[role="radio"]` |
| Select/Dropdown | `select`, `[role="combobox"]`, `[role="listbox"]` |
| Textarea | `textarea` |
| Tab | `[role="tab"]` |
| Menu item | `[role="menuitem"]`, `[role="menuitemcheckbox"]`, `[role="menuitemradio"]` |
| Dialog trigger | Elements with `aria-haspopup` or `aria-controls` referencing `[role="dialog"]` |
| Search bar | `input[type="search"]`, `[role="searchbox"]` |
| Pagination | `[aria-label*="page"]`, `[aria-label*="next"]`, `[aria-label*="previous"]` |
| Date picker | `input[type="date"]`, `input[type="datetime-local"]` |
| File upload | `input[type="file"]` |

#### FR5.2: Per-Control Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `controlId` | string (UUID) | yes | Stable ID per (pageId, selector) |
| `pageId` | string (UUID) | yes | Parent page |
| `selector` | string | yes | Unique CSS selector from document root |
| `xpath` | string | no | XPath fallback |
| `role` | string | yes | ARIA role |
| `type` | string | yes | HTML type or tag |
| `label` | string | no | aria-label > `<label>` > title > placeholder > innerText |
| `action` | string | yes | click, type, select, toggle, upload, navigate |
| `visible` | boolean | yes | Visible at page load |
| `enabled` | boolean | yes | Not disabled |
| `href` | string | no | Resolved absolute URL for links |
| `bbox` | BoundingBox | no | {x, y, width, height} |
| `nearbyText` | string | no | Up to 100 chars of surrounding text |
| `section` | string | no | Nearest landmark aria-label |
| `normalizedAction` | string | no | LLM-inferred action type |
| `confidence` | number | no | 0.0-1.0 confidence for inferred fields |
| `updatedAt` | string | no | ISO8601, set on incremental update |

#### FR5.3: Selector Stability Priority

Prefer selectors in this order: `data-testid` > `id` > `aria-label` > `name` attribute > constructed CSS path.

#### FR5.4: Bounding Box Capture

Inject JavaScript using `page.evaluate()` to call `getBoundingClientRect()` for all matched elements. Elements with zero width/height are marked `visible: false`.

#### FR5.5: Control Deduplication

Two controls on the same page are duplicates if they share the same `selector` OR the same (`role`, `label`, `section`) triple. Keep the one with more populated fields.

---

### FR6: Semantic Enrichment (LLM)

#### FR6.1: Page Summarization

**Input assembled by the library (sent to `LLMProvider.complete()`):**
```
URL: {page.url}
Title: {page.title}
Headings: {list of h1-h4 text}
Landmarks: {list of aria-labels}
Controls: {top 20 controls: label, type, action}
```

**System prompt:**
```
You are a UI analysis assistant. Return ONLY valid JSON with these exact keys:
{
  "pagePurpose": "<single sentence>",
  "functionalityCategory": "<one of: dashboard|form|list_view|detail_view|settings|auth|navigation|report|search|admin|other>",
  "primaryActions": ["<up to 5 action strings>"],
  "preconditions": ["<strings, empty array if none>"],
  "destructiveActions": ["<control labels that delete/reset/remove>"]
}
```

#### FR6.2: Control Normalization

**System prompt:**
```
Classify this UI control into exactly one of:
submit_form | navigate | open_modal | open_drawer | trigger_download | trigger_upload |
delete_record | create_record | edit_record | toggle_setting | expand_section |
search | filter | sort | paginate | logout | other
Return only the classification string.
Input: Label="{label}", Page purpose="{pagePurpose}", Nearby text="{nearbyText}"
```

#### FR6.3: LLM Cache

- Cache all LLM responses in `llm_cache` SQLite table: `(promptHash TEXT PRIMARY KEY, response TEXT, createdAt INTEGER)`.
- Key: `sha256(providerName + model + promptText)`.
- TTL: `LLM_CACHE_TTL_HOURS` (default 72h). Check `createdAt + ttl > now()`.
- Cache hits skip the LLM call entirely and log at `DEBUG` level.

#### FR6.4: Enrichment is Batch Post-Processing

Run all DOM extraction first. LLM enrichment runs after all pages are crawled. This keeps browser contexts busy during crawl and avoids interleaving slow LLM calls with page loading.

---

### FR7: Navigation Graph (graphology)

#### FR7.1: Node Types

| Type | ID | Attributes |
|---|---|---|
| `PageNode` | `page:{pageId}` | url, title, authRequired, functionalityCategory |
| `ControlNode` | `control:{controlId}` | label, type, action, normalizedAction |

#### FR7.2: Edge Types

| Edge | Source | Target |
|---|---|---|
| `LINKS_TO` | PageNode | PageNode |
| `CONTAINS` | PageNode | ControlNode |
| `NAVIGATES_TO` | ControlNode | PageNode |
| `TRIGGERS_MODAL` | ControlNode | ControlNode |

#### FR7.3: Graph Operations

- Use `graphology` (`DirectedGraph`) in-memory.
- Build incrementally as crawl progresses.
- Persist graph as `graph.json` (graphology serialization format) after crawl.
- Load graph from `graph.json` for path queries without re-crawling.

#### FR7.4: Path Queries (implemented using `graphology-shortest-path`)

```typescript
result.shortestPath(fromUrl: string, toUrl: string): GraphPathStep[]
result.allPaths(fromUrl: string, toUrl: string, maxHops?: number): GraphPathStep[][]
result.neighbors(url: string): PageEntity[]
```

---

### FR8: Search and Query Interface

#### FR8.1: QueryEngine class

```typescript
class QueryEngine {
  getPage(url: string): PageEntity | null
  findPages(opts: { query?: string; category?: string; authRequired?: boolean }): PageEntity[]
  findControls(opts: { query?: string; pageUrl?: string; actionType?: string; section?: string }): ControlEntity[]
  shortestPath(fromUrl: string, toUrl: string): GraphPathStep[]
  allPaths(fromUrl: string, toUrl: string, maxHops?: number): GraphPathStep[][]
  neighbors(url: string): PageEntity[]
}
```

#### FR8.2: Full-Text Search

- Enable SQLite FTS5 on `pages(title, functionalitySummary, contentSummary)` and `controls(label, nearbyText)`.
- Use `MATCH` syntax. Rank by BM25 score.
- All `findPages()` and `findControls()` calls with a `query` string use FTS5.

#### FR8.3: REST API

The local web server exposes these endpoints (consumed by the browser UI):

```
GET  /api/crawls                              — list all crawl runs
GET  /api/crawls/:crawlId                     — get crawl metadata
GET  /api/crawls/:crawlId/pages               — list pages in crawl
GET  /api/crawls/:crawlId/pages/:pageId       — get page detail with controls
GET  /api/crawls/:crawlId/graph               — get graph.json for visualization
GET  /api/crawls/:crawlId/search?q=...        — FTS search across pages and controls
GET  /api/crawls/:crawlId/controls?page=...   — get controls, filterable
POST /api/crawls/:crawlId/diff/:otherCrawlId  — compute diff
GET  /api/crawls/:crawlId/path?from=...&to=.  — shortest path query
POST /api/crawl                               — start a new crawl (returns crawlId)
POST /api/crawls/:crawlId/update              — trigger incremental update
DELETE /api/crawls/:crawlId                   — delete a crawl snapshot
```

All responses return `Content-Type: application/json`. Errors return `{ error: string, code: string }`.

---

### FR9: Web UI (Browser Application)

The web UI is a single-page application served by the Fastify server at `http://localhost:{UI_PORT}`. It is built with vanilla HTML/CSS/JavaScript (no frontend framework required for v1).

#### FR9.1: Layout

```
┌─────────────────────────────────────────────────────────────┐
│  SiteMap Builder     [History] [Graph] [Search] [Diff]      │
│  ───────────────────────────────────────────────────────    │
│  Sidebar (crawl list)  │  Main content area                 │
│                        │                                     │
│  + New Crawl           │  [Selected view renders here]       │
│  ─────────────         │                                     │
│  > run_001 (today)     │                                     │
│    run_002 (yesterday) │                                     │
│    run_003 (3d ago)    │                                     │
│                        │                                     │
│  ─────────────────────────────────────────────────────────  │
│  WebLLM Chat (on-device inference)  [Model: Phi-4-mini]     │
└─────────────────────────────────────────────────────────────┘
```

#### FR9.2: History Panel

- List all crawl runs ordered by `startedAt` descending.
- Each row shows: `crawlId` (truncated), `seedUrl`, `startedAt` (relative time), `pagesVisited`, `controlsExtracted`, `status` (badge: success/partial/failed/running).
- Clicking a row selects it and loads its data in the main content area.
- "New Crawl" button opens a modal with a URL input and auth mode selector. Submits `POST /api/crawl`.
- A running crawl shows a live progress indicator (polled every 3s via `GET /api/crawls/:id`).
- "Delete" button (with confirmation dialog) calls `DELETE /api/crawls/:id`.

#### FR9.3: Graph Visualization View

- Render the `graph.json` for the selected crawl using **Cytoscape.js**.
- **Default layout:** `cose-bilkent` (force-directed, handles large graphs well).
- **Node styles:**
  - PageNode: ellipse shape. Size proportional to number of controls.
  - Auth-required pages: gold fill (`#F59E0B`).
  - Non-auth pages: blue fill (`#3B82F6`).
  - Currently selected page: green fill (`#10B981`).
  - ControlNode: rectangle shape, smaller, grey fill.
- **Edge styles:**
  - `LINKS_TO`: solid grey arrow.
  - `NAVIGATES_TO`: dashed blue arrow.
  - `CONTAINS`: dotted light grey (optional, toggleable).
  - `TRIGGERS_MODAL`: dashed orange arrow.
- **Controls:**
  - Zoom in/out buttons + scroll-to-zoom.
  - Fit-to-screen button.
  - Layout selector: force-directed | hierarchical | concentric | breadthfirst.
  - Toggle: show/hide ControlNodes (default: hidden to reduce clutter).
  - Toggle: show/hide auth-required pages only.
  - Search/filter nodes by label (highlights matching nodes, dims others).
- **Click interaction:**
  - Clicking a PageNode: opens a side panel showing page details (URL, title, `functionalitySummary`, `primaryActions`, `preconditions`, `destructiveActions`, list of controls).
  - Clicking a ControlNode: shows control details (label, selector, action, normalizedAction, bbox, nearbyText).
  - Right-clicking a node: context menu with "Set as path start" / "Set as path end". When both are set, renders the shortest path highlighted in green.
- **Mini-map:** A small overview map in the corner showing the full graph with the current viewport highlighted.

#### FR9.4: Page Explorer View

- A searchable, filterable table of all pages in the selected crawl.
- Columns: URL path, title, `functionalityCategory` (badge), control count, depth, auth required (icon), crawled at.
- Filters: category dropdown, auth-required toggle, depth range slider.
- Search input using FTS5 via `GET /api/crawls/:id/search?q=...`.
- Clicking a row expands an inline detail panel showing all controls in a sub-table.

#### FR9.5: Control Search View

- A global search panel with:
  - Free-text query input.
  - Filter by: `action type`, `section`, `page URL`, `auth required`.
  - Results listed as cards: control label, page URL, action type, selector, nearby text snippet.
  - Clicking a result navigates the graph view to that control's page.

#### FR9.6: Diff View

- Select two crawl runs from two dropdowns.
- Click "Compare" to call `POST /api/crawls/:a/diff/:b`.
- Display results in a three-column layout:
  - Left: Removed pages/controls (red background).
  - Center: Changed pages/controls (yellow background), showing before/after field values.
  - Right: Added pages/controls (green background).
- Summary bar at top: "X pages added, Y pages removed, Z pages changed, N controls added..."
- Download buttons: `diff.json` | `diff_summary.txt`.

#### FR9.7: WebLLM Chat Panel

- A collapsible chat panel at the bottom of the UI.
- On first open: show a model selector dropdown (populated from `WEBLLM_MODEL` env var, with option to pick from a list of supported models).
- Show a download progress bar while the model initializes (WebLLM downloads and caches model shards).
- Once loaded: a chat input where the user can ask questions about the currently selected crawl.
- The chat context includes: the selected page's data or the full `sitemap.json` (summarized to fit context window).
- Example prompts shown as chips: "What pages handle billing?", "Which buttons delete data?", "How do I get from login to settings?".
- All inference runs locally in the browser via WebGPU. No data leaves the machine.
- "Clear model cache" button to free browser storage.

---

### FR10: Export Formats

#### FR10.1: `sitemap.json`

```json
{
  "crawlId": "uuid",
  "crawledAt": "ISO8601",
  "seedUrl": "...",
  "totalPages": 42,
  "totalControls": 317,
  "pages": [
    {
      "pageId": "...",
      "url": "...",
      "title": "...",
      "authRequired": true,
      "depth": 2,
      "functionalitySummary": "...",
      "functionalityCategory": "...",
      "primaryActions": [],
      "preconditions": [],
      "destructiveActions": [],
      "controls": [],
      "outgoingLinks": []
    }
  ]
}
```

#### FR10.2: `graph.json`

Graphology serialization format:
```json
{
  "attributes": { "crawlId": "...", "seedUrl": "..." },
  "nodes": [ {"key": "page:uuid", "attributes": { "url": "...", "title": "...", "type": "page" }} ],
  "edges": [ {"source": "page:uuid", "target": "page:uuid2", "attributes": { "type": "LINKS_TO" }} ]
}
```

#### FR10.3: `graph.dot`

Graphviz DOT file. PageNodes as ellipses (gold if auth-required, blue otherwise). ControlNodes as boxes. `LINKS_TO` solid arrows. `NAVIGATES_TO` dashed arrows. Controls grouped in `subgraph cluster_*` by section.

#### FR10.4: `controls.jsonl`

One JSON object per line per control. Suitable for embedding pipelines:
```json
{"controlId":"...","pageUrl":"...","pageTitle":"...","label":"...","type":"...","action":"...","normalizedAction":"...","nearbyText":"...","section":"...","selector":"..."}
```

#### FR10.5: `crawl_metadata.json`

```json
{
  "crawlId": "uuid",
  "startedAt": "ISO8601",
  "completedAt": "ISO8601",
  "seedUrl": "...",
  "pagesVisited": 42,
  "pagesFailed": 2,
  "pagesSkipped": 8,
  "controlsExtracted": 317,
  "authMode": "manual",
  "llmProvider": "ollama",
  "llmModel": "qwen3:8b",
  "configHash": "sha256",
  "failedPages": []
}
```

---

### FR11: Versioning, Diff, and Incremental Updates

#### FR11.1: Snapshot Storage

- Each crawl run gets a unique `crawlId` (UUID).
- All pages, controls, and edges stored tagged with `crawlId`.
- Multiple snapshots coexist in the same SQLite DB.
- The `crawl_metadata` table stores one row per crawl.

#### FR11.2: Diff Computation

`result.diff(crawlIdA, crawlIdB)` or `sitemap-builder diff --a <id> --b <id>` produces a `SiteMapDiff`:

**Page-level diff** (matched by normalized URL):
- `addedPages`: in B but not in A.
- `removedPages`: in A but not in B.
- `changedPages`: in both, where `title`, `functionalitySummary`, or `functionalityCategory` changed.

**Control-level diff per page** (matched by `selector`):
- `addedControls`, `removedControls`.
- `changedControls`: where `label`, `enabled`, `visible`, or `normalizedAction` changed.

Outputs: `diff.json` (machine-readable) and `diff_summary.txt` (human-readable).

#### FR11.3: Incremental Update

`sitemap-builder update --crawl-id <id> [--url <url>] [--depth <n>]`

**Behavior:**
- If `--url` is provided: re-crawl only that URL (and optionally its subtree up to `--depth`).
- If `--url` is not provided: re-crawl all pages in the snapshot that have changed (detected via HTTP ETag or Last-Modified headers, or by comparing page title/control count).
- Merge strategy: update pages and controls in-place within the existing `crawlId`. Set `updatedAt` on changed records.
- After update, automatically compute a diff between the pre-update and post-update state and store it.
- The graph is rebuilt incrementally: only affected nodes and edges are updated.
- The UI shows `updatedAt` alongside `crawledAt` for pages that were refreshed.

**Change Detection Strategy:**
- **Step 1:** HEAD request to each page URL. Check `ETag` and `Last-Modified` headers.
- **Step 2:** If headers suggest no change, skip re-crawl of that page.
- **Step 3:** If no cache headers available, load the page and compare `document.title` and control count against stored values.
- **Step 4:** If changed, re-extract all controls and re-run LLM enrichment for that page.

---

## Non-Functional Requirements

### Performance
- **NFR-P1:** Handle at least 200 pages per run.
- **NFR-P2:** Concurrency up to 5 parallel Playwright page contexts via `p-queue`.
- **NFR-P3:** No re-visits of already-visited URLs unless `forceRevisit: true`.
- **NFR-P4:** Page extraction completes within 10s per page under normal conditions.
- **NFR-P5:** REST API responses under 200ms for cached queries on a 200-page DB.
- **NFR-P6:** Graph visualization renders up to 500 nodes smoothly in Cytoscape.js (use `cose-bilkent` layout which handles this well).
- **NFR-P7:** WebLLM model loads within 30s on a machine with discrete GPU; shows progress bar during load.

### Reliability
- **NFR-R1:** Retry transient browser failures up to 3 times with exponential backoff (2s, 4s, 8s).
- **NFR-R2:** Persist crawl progress to SQLite after each page. Resume interrupted crawls.
- **NFR-R3:** Mark failed pages with `status: "failed"`, `failureReason`, `failureCode`.
- **NFR-R4:** LLM enrichment failures do not crash the crawl; leave fields as `null` and log warning.
- **NFR-R5:** Produce `crawl_metadata.json` even if some pages failed.

### Security
- **NFR-S1:** Never log plaintext credentials (password `fill` values) at any log level.
- **NFR-S2:** Mask password values in config echo output.
- **NFR-S3:** Session state files written with mode `0o600` on POSIX.
- **NFR-S4:** `ENCRYPT_SESSION=true` in `.env`: encrypt session file with AES-256-GCM, key from `SESSION_PASSPHRASE`.
- **NFR-S5:** Domain scoping enforced before any URL is loaded.
- **NFR-S6:** `REDACT_PATTERNS` in `.env`: comma-separated regex strings. Matching text replaced with `[REDACTED]` before storage.
- **NFR-S7:** The local web server (`UI_HOST=localhost`) must not bind to `0.0.0.0` by default.
- **NFR-S8:** WebLLM inference runs entirely in the browser. Page content sent to WebLLM never leaves the machine.

### Extensibility
- **NFR-E1:** Abstract `LLMProvider` interface allows new providers without changing core code.
- **NFR-E2:** Abstract `StorageBackend` interface allows swapping SQLite for another store.
- **NFR-E3:** Abstract `Exporter` interface for adding new export formats.
- **NFR-E4:** `interaction_recipes` config for scripted pre-extraction expansion of menus/tabs.

### Developer Experience
- **NFR-D1:** Full TypeScript with `strict: true`. Zero type errors.
- **NFR-D2:** All public types exported from `sitemap-builder` package index.
- **NFR-D3:** CLI `--help` for every command with all options documented.
- **NFR-D4:** Structured logs using `pino` at configurable level (`LOG_LEVEL` in `.env`).
- **NFR-D5:** `.env.example` file shipped with all supported variables and inline comments.
- **NFR-D6:** `README.md` with 5-minute quickstart covering: install, `.env` setup, crawl, open UI.

---

## Architecture

```
sitemap-builder/
  CLI (commander.js)
    sitemap-builder crawl ...
    sitemap-builder update ...
    sitemap-builder export ...
    sitemap-builder search ...
    sitemap-builder diff ...
    sitemap-builder ui         <- starts web server
    |
    v
  SiteMapBuilder (src/builder.ts)
    Orchestrates all phases
    |
    +-- CrawlOrchestrator (src/crawler/orchestrator.ts)
    |     p-queue concurrency, BFS/DFS, visited set
    |     |
    |     +-- BrowserSessionManager (src/crawler/session.ts)
    |     |     Playwright Browser/Context/Page, session save/load
    |     |
    |     +-- DiscoveryEngine (src/crawler/discovery.ts)
    |           href extraction, URL normalization, filtering
    |
    +-- DOMExtractor (src/extraction/domControls.ts)
    |     page.evaluate() JS injection, bboxes, ARIA labels
    |
    +-- SemanticEnrichmentLayer (src/extraction/semanticEnrichment.ts)
    |     LLM prompt assembly, provider calls, cache, validation
    |
    +-- LLM Provider (src/llm/*.ts)
    |     OllamaProvider | OpenAIProvider | AzureOpenAIProvider
    |     AzureFoundryProvider | GoogleProvider
    |
    +-- GraphBuilder (src/graph/builder.ts)
    |     graphology DirectedGraph, edge construction, path queries
    |
    +-- StorageBackend (src/storage/sqlite.ts)
    |     better-sqlite3, FTS5, crawl_metadata, llm_cache
    |
    +-- QueryEngine (src/search/query.ts)
    |     typed query methods over SQLite
    |
    +-- ExporterLayer (src/export/*.ts)
    |     JSONExporter, DOTExporter, JSONLExporter, GraphJSONExporter
    |
    +-- IncrementalUpdater (src/crawler/incrementalUpdate.ts)
          ETag/Last-Modified check, selective re-crawl, merge

  Web Server (src/ui/server.ts)
    Fastify serving:
    - REST API (src/ui/routes/*.ts)
    - Static SPA (src/ui/public/)
      - index.html
      - app.js (Cytoscape.js, WebLLM, vanilla JS)
      - style.css
```

---

## Technology Stack

| Layer | Library | Version | Notes |
|---|---|---|---|
| Language | TypeScript | `>=5.4` | `strict: true` |
| Browser automation | `playwright` | `>=1.44` | Chromium, async API |
| Crawl concurrency | `p-queue` | `>=8.0` | Promise-based queue with concurrency limit |
| Schema validation | `zod` | `>=3.22` | TypeScript-first validation |
| Graph (in-memory) | `graphology` | `>=0.25` | Directed graph, serializable |
| Graph paths | `graphology-shortest-path` | `>=2.0` | Dijkstra + unweighted BFS |
| Graph export | `graphology-graphml` | — | DOT export via custom serializer |
| Storage | `better-sqlite3` | `>=9.4` | Synchronous SQLite, FTS5 |
| Web server | `fastify` | `>=4.0` | Fast, low-overhead HTTP server |
| CLI | `commander` | `>=12.0` | Full-featured CLI framework |
| Config | `dotenv` + `js-yaml` | — | `.env` and YAML config |
| Logging | `pino` | `>=9.0` | Structured JSON logs |
| OpenAI provider | `openai` | `>=4.0` | Official SDK (also used for Azure OpenAI) |
| Azure Foundry | `@azure/ai-projects` + `@azure/identity` | — | Official Azure AI Foundry SDK |
| Google provider | `@google/genai` | `>=0.7` | Official Gemini SDK |
| Graph viz (UI) | `cytoscape` + `cytoscape-cose-bilkent` | `>=3.29` | Browser-side graph rendering |
| Browser LLM (UI) | `@mlc-ai/web-llm` | `>=0.2` | WebGPU inference (Phi-4, Gemma) |
| Testing | `vitest` | `>=1.6` | Jest-compatible, fast |
| Type checking | `tsc` | `>=5.4` | Strict mode, zero errors |
| Build | `tsup` | `>=8.0` | Bundles CLI and server |
| UI build | `esbuild` | `>=0.21` | Bundles browser JS (includes WebLLM) |

---

## Data Models (TypeScript + Zod)

### Environment Schema

```typescript
// src/config/env.ts
import { z } from "zod";

export const EnvSchema = z.object({
  LLM_PROVIDER: z.enum(["ollama","openai","azure-openai","azure-foundry","google","none"]).default("none"),
  LLM_PROVIDER_FALLBACK: z.enum(["ollama","openai","azure-openai","azure-foundry","google","none"]).optional(),
  PAGE_SUMMARY_PROVIDER: z.string().optional(),
  CONTROL_NORMALIZE_PROVIDER: z.string().optional(),

  OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().default("qwen3:8b"),

  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),

  AZURE_OPENAI_API_KEY: z.string().optional(),
  AZURE_OPENAI_ENDPOINT: z.string().url().optional(),
  AZURE_OPENAI_DEPLOYMENT: z.string().optional(),
  AZURE_OPENAI_API_VERSION: z.string().default("2025-01-01-preview"),

  AZURE_FOUNDRY_PROJECT_ENDPOINT: z.string().url().optional(),
  AZURE_FOUNDRY_MODEL: z.string().default("Phi-4"),

  GOOGLE_API_KEY: z.string().optional(),
  GOOGLE_MODEL: z.string().default("gemini-2.0-flash"),

  WEBLLM_MODEL: z.string().default("Phi-4-mini-instruct-q4f16_1-MLC"),

  LLM_CACHE_TTL_HOURS: z.coerce.number().default(72),
  LLM_TEMPERATURE: z.coerce.number().default(0),

  UI_PORT: z.coerce.number().default(3000),
  UI_HOST: z.string().default("localhost"),

  DB_PATH: z.string().default("./artifacts/site_map.db"),
  SESSION_PATH: z.string().default("./artifacts/session.json"),
  ENCRYPT_SESSION: z.coerce.boolean().default(false),
  SESSION_PASSPHRASE: z.string().optional(),
  REDACT_PATTERNS: z.string().optional(),
  LOG_LEVEL: z.enum(["trace","debug","info","warn","error"]).default("info"),
});

export type Env = z.infer<typeof EnvSchema>;
```

### Crawl Config Schema

```typescript
// src/config/crawl.ts
import { z } from "zod";

export const LoginStepSchema = z.object({
  action: z.enum(["navigate","fill","click","waitForSelector","waitForURL","pressKey","waitSeconds"]),
  selector: z.string().optional(),
  value: z.string().optional(),
  timeoutMs: z.number().default(10000),
});

export const AuthConfigSchema = z.object({
  mode: z.enum(["none","manual","scripted"]).default("none"),
  loginUrl: z.string().url().optional(),
  successUrlContains: z.string().optional(),
  successSelector: z.string().optional(),
  timeoutSeconds: z.number().default(300),
  steps: z.array(LoginStepSchema).default([]),
  reuseSession: z.boolean().default(true),
  mfaPause: z.boolean().default(false),
});

export const InteractionRecipeSchema = z.object({
  urlPattern: z.string(),
  steps: z.array(LoginStepSchema),
});

export const CrawlConfigSchema = z.object({
  seedUrl: z.string().url(),
  allowedDomains: z.array(z.string()).default([]),
  deniedUrlPatterns: z.array(z.string()).default([]),
  maxDepth: z.number().min(1).max(20).default(3),
  maxPages: z.number().min(1).max(10000).default(100),
  concurrency: z.number().min(1).max(5).default(1),
  includeQueryParams: z.boolean().default(false),
  forceRevisit: z.boolean().default(false),
  auth: AuthConfigSchema.default({}),
  interactionRecipes: z.array(InteractionRecipeSchema).default([]),
  captureScreenshots: z.boolean().default(false),
  includeHidden: z.boolean().default(false),
});

export type CrawlConfig = z.infer<typeof CrawlConfigSchema>;
```

### Entity Types

```typescript
// src/schemas.ts
export interface BoundingBox { x: number; y: number; width: number; height: number; }

export interface PageEntity {
  pageId: string;            // UUID
  crawlId: string;           // UUID
  url: string;
  path: string;
  title: string;
  canonicalUrl?: string;
  authRequired: boolean;
  depth: number;
  status: "success" | "failed" | "skipped" | "session_expired";
  failureReason?: string;
  failureCode?: string;
  functionalitySummary?: string;
  functionalityCategory?: string;
  primaryActions: string[];
  preconditions: string[];
  destructiveActions: string[];
  contentSummary?: string;
  screenshotPath?: string;
  crawledAt: string;         // ISO8601
  updatedAt?: string;        // ISO8601, set on incremental update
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
  sourceId: string;          // "page:{uuid}" or "control:{uuid}"
  targetId: string;
  edgeType: "LINKS_TO" | "CONTAINS" | "NAVIGATES_TO" | "TRIGGERS_MODAL";
}

export interface ControlDiff {
  selector: string;
  changeType: "added" | "removed" | "changed";
  changedFields: string[];
  before?: ControlEntity;
  after?: ControlEntity;
}

export interface PageDiff {
  url: string;
  changeType: "added" | "removed" | "changed";
  changedFields: string[];
  controlDiffs: ControlDiff[];
}

export interface SiteMapDiff {
  crawlIdA: string;
  crawlIdB: string;
  generatedAt: string;
  summary: {
    pagesAdded: number; pagesRemoved: number; pagesChanged: number;
    controlsAdded: number; controlsRemoved: number; controlsChanged: number;
  };
  pageDiffs: PageDiff[];
}

export interface GraphPathStep {
  type: "page" | "control";
  id: string;
  label: string;
  url?: string;
  edgeType?: string;
}
```

---

## Crawl Flow (7 Phases)

### Phase 1: Initialization
1. Load `.env` with `dotenv`. Validate with `EnvSchema`. Throw `ConfigError` on failure.
2. Load `config.yaml` if provided. Validate with `CrawlConfigSchema`. Apply defaults.
3. If `allowedDomains` is empty, set to domain of `seedUrl`.
4. Generate new `crawlId` (UUID v4).
5. Open SQLite DB at `DB_PATH`. Run schema migrations. Insert `crawl_metadata` row with `status: "running"`.
6. Initialize URL queue (array as BFS deque) with `seedUrl` at depth 0.
7. Initialize `visitedUrls` Set.
8. Launch Playwright with Chromium. Initialize `p-queue` with `concurrency` limit.
9. Create and verify LLM provider via `provider.isAvailable()`. Log provider name and model.

### Phase 2: Public Crawl
For each URL dequeued:
1. Skip if in `visitedUrls`, over `maxDepth`, or matches `deniedUrlPatterns`.
2. Load page. Wait for `networkidle` or 10s timeout.
3. If redirected to login page, defer URL to authenticated queue. Mark `authRequired: true`.
4. Extract page metadata. Store `PageEntity` to SQLite.
5. Execute any matching `interactionRecipes` before extraction.
6. Run `DOMExtractor`. Store `ControlEntity` records.
7. Run `DiscoveryEngine`. Enqueue new URLs.
8. Add graph nodes and edges. Mark URL visited.
9. Repeat until queue empty or `maxPages` reached.

### Phase 3: Authentication
1. If `auth.mode === "none"`, skip.
2. If `reuseSession && sessionFile exists`, load session and validate. If valid, skip to Phase 4.
3. Execute login flow (manual or scripted).
4. Save session state with `0o600` file permissions. Encrypt if `ENCRYPT_SESSION=true`.

### Phase 4: Authenticated Crawl
Same as Phase 2 but with authenticated Playwright context and `authRequired: true` on all pages.

### Phase 5: Semantic Enrichment (Batch)
1. Fetch pages from SQLite where `functionalitySummary IS NULL` and `status = "success"`.
2. For each page: check LLM cache. If miss, call provider, validate JSON, store result.
3. For each control with `action = "click"`: normalize action via LLM.
4. Update all records in SQLite.

### Phase 6: Graph Finalization
1. Resolve `NAVIGATES_TO` edges from control `href` values.
2. Compute weakly connected components. Log unreachable pages.
3. Serialize graph to `graph.json`.

### Phase 7: Export
1. Run all enabled exporters (JSON, DOT, JSONL, graph.json).
2. Write `crawl_metadata.json`.
3. Update `crawl_metadata` row: `status: "complete"`, `completedAt`.
4. Print summary to stdout.

---

## TypeScript API

```typescript
import { SiteMapBuilder, QueryEngine } from "sitemap-builder";

// Run a crawl
const builder = new SiteMapBuilder({
  configPath: "./config.yaml",
  envPath: "./.env",
});
const result = await builder.build();

// Query results
const page = result.getPage("/dashboard");                          // PageEntity | null
const pages = result.findPages({ query: "billing" });              // PageEntity[]
const controls = result.findControls({ query: "save" });           // ControlEntity[]
const controls2 = result.findControls({ pageUrl: "/dashboard" });  // ControlEntity[]
const path = result.shortestPath("/", "/settings/billing");        // GraphPathStep[]
result.export("./output/");

// Diff
const diff = result.diff(crawlIdA, crawlIdB);                     // SiteMapDiff

// Query existing DB directly
const engine = new QueryEngine({ dbPath: "./artifacts/site_map.db" });
const pages = engine.findPages({ category: "settings" });
```

---

## CLI Reference

```bash
# Crawl
sitemap-builder crawl https://example.com --manual-login
sitemap-builder crawl https://example.com --config config.yaml
sitemap-builder crawl https://example.com --max-depth 5 --max-pages 200 --concurrency 3

# Incremental update
sitemap-builder update --crawl-id <uuid>                          # update all changed pages
sitemap-builder update --crawl-id <uuid> --url /settings          # update one page
sitemap-builder update --crawl-id <uuid> --url /settings --depth 2 # update subtree

# Export
sitemap-builder export --crawl-id <uuid> --format dot --output ./exports/
sitemap-builder export --crawl-id <uuid> --format json

# Search
sitemap-builder search --crawl-id <uuid> --query "billing settings"
sitemap-builder search --crawl-id <uuid> --action-type submit_form
sitemap-builder search --crawl-id <uuid> --page-url /dashboard

# Diff
sitemap-builder diff --a <uuid_a> --b <uuid_b>
sitemap-builder diff --a <uuid_a> --b <uuid_b> --output ./diffs/

# History
sitemap-builder history                                           # list all crawls in DB
sitemap-builder summary --crawl-id <uuid>                        # detailed summary

# Web UI
sitemap-builder ui                                               # start at http://localhost:3000
sitemap-builder ui --port 8080 --host 0.0.0.0

# LLM provider check
sitemap-builder check-provider                                   # verify configured provider is reachable
```

All commands support: `--log-level`, `--db-path`, `--env-file`, `--quiet`.

---

## Functional Semantics for Automation

Each page exposes a semantic object consumable directly by a CUA:

```json
{
  "pageUrl": "/users",
  "pagePurpose": "Browse, filter, and manage users",
  "functionalityCategory": "list_view",
  "primaryActions": [
    "Search users by name or email",
    "Open user details",
    "Create new user",
    "Export filtered results to CSV",
    "Deactivate a user account"
  ],
  "preconditions": [],
  "destructiveActions": ["Deactivate user", "Delete user"],
  "notableControls": [
    { "label": "Add user", "action": "click", "normalizedAction": "create_record", "selector": "button[data-testid=\'add-user\']" },
    { "label": "Search by name", "action": "type", "normalizedAction": "search", "selector": "input[placeholder=\'Search users\']" },
    { "label": "Export CSV", "action": "click", "normalizedAction": "trigger_download", "selector": "button[aria-label=\'Export CSV\']" }
  ]
}
```

---

## Acceptance Criteria

| # | Criterion | Verification |
|---|---|---|
| AC1 | `sitemap-builder crawl <url>` produces `sitemap.json` | CLI integration test |
| AC2 | Manual login preserves session across browser restart | Integration test |
| AC3 | Common controls extracted with label, selector, action | Unit test vs HTML fixtures |
| AC4 | `result.getPage("/dashboard")` returns `functionalitySummary` | Integration test |
| AC5 | `result.findControls({ query: "save" })` returns matches | Integration test |
| AC6 | `result.shortestPath("/", "/settings/billing")` returns path | Unit test vs graph fixture |
| AC7 | `graph.dot` opens in Graphviz without errors | End-to-end test |
| AC8 | Crawler respects `maxDepth` | Unit test |
| AC9 | Crawler never visits URLs outside `allowedDomains` | Unit test |
| AC10 | Diff correctly identifies added/removed/changed pages and controls | Integration test with known fixtures |
| AC11 | Interrupted crawl resumes without re-crawling visited pages | Integration test |
| AC12 | TypeScript compiles with `strict: true`, zero errors | CI check |
| AC13 | Session file written with `0o600` permissions on POSIX | Integration test |
| AC14 | Switching `LLM_PROVIDER` in `.env` changes the active provider without code changes | Integration test with mock providers |
| AC15 | Web UI loads at `http://localhost:3000` and lists crawl history | Browser automation test |
| AC16 | Graph visualization renders nodes and edges for a known fixture crawl | Browser automation test |
| AC17 | WebLLM panel loads and responds to a query without network requests | Browser test with network interceptor |
| AC18 | `sitemap-builder update --crawl-id <id> --url /settings` re-crawls only that page | Integration test |
| AC19 | Incremental update merges changed controls and sets `updatedAt` | Integration test |
| AC20 | `LLM_PROVIDER=none` produces a valid sitemap with all LLM fields as `null` | Integration test |

---

## Metrics

| Metric | Target | Measurement |
|---|---|---|
| Crawl success rate | >= 95% pages `status: "success"` | `crawl_metadata.json` |
| Controls extracted per page | >= 5 on typical dashboard | Aggregate DB query |
| Control label precision | >= 90% on HTML fixtures | Unit tests |
| REST API latency | < 200ms for cached queries | Benchmark test |
| Graph render time (500 nodes) | < 3s in Cytoscape.js | Browser perf test |
| WebLLM first token (Phi-4-mini) | < 5s after model load | Browser perf test |
| LLM cache hit rate | > 80% on re-runs | `llm_cache` query |
| Incremental update time | < 30% of full crawl time | Benchmark vs full crawl |

---

## Risks and Mitigations

### Risk 1: Dynamic SPAs Hide Controls

**Mitigations:**
- `interactionRecipes` config: define Playwright steps to expand menus/tabs before extraction.
- Auto-detect `aria-haspopup` / `aria-expanded="false"` and click them before extraction. Cap at 3 attempts.
- Mark unexplored pages with `explorationStatus: "partial"`.

### Risk 2: Selectors Are Unstable

**Mitigations:**
- Prefer `data-testid` > `id` > `aria-label` > `name` > CSS path.
- Store `selector`, `xpath`, `label`, `nearbyText`, `section` as fallback locators.
- Diff output flags selector-only changes where `label + section` still match.

### Risk 3: Login Flows Vary Significantly

**Mitigations:**
- Manual login is always the universal fallback.
- Scripted login supports any Playwright action sequence.
- `mfaPause: true` allows mid-sequence manual MFA entry.
- Abstract `AuthProvider` allows custom login implementations.

### Risk 4: LLM Hallucination

**Mitigations:**
- Raw DOM data always stored alongside LLM-inferred fields.
- LLM output validated against Zod schema before storage. Invalid responses logged and skipped.
- `confidence` field on all inferred fields; agents can filter by threshold.
- `LLM_TEMPERATURE=0` (deterministic).
- `LLM_PROVIDER=none` produces fully LLM-free sitemap.

### Risk 5: WebLLM Model Download Size

**Mitigations:**
- Default model `Phi-4-mini-instruct-q4f16_1-MLC` is ~2.2GB — show a clear download progress bar.
- Browser caches model shards in Cache Storage after first download.
- "Clear cache" button available in UI for storage management.
- User can select a smaller model (e.g., `gemma-2-2b-it-q4f16_1-MLC` at ~1.4GB).

### Risk 6: Azure Foundry / Google Auth Complexity

**Mitigations:**
- Azure Foundry uses `DefaultAzureCredential` — works with Azure CLI login, environment variables, managed identity.
- Google uses a simple API key (`GOOGLE_API_KEY`) — simplest auth pattern.
- `sitemap-builder check-provider` CLI command validates credentials before crawl starts.

---

## Milestones

### Milestone 1: Core Crawl and Storage (Node.js Foundation)

| Task | Detail |
|---|---|
| M1.1 | Set up TypeScript project: `tsconfig.json` with `strict: true`, `tsup` build, `vitest` test setup |
| M1.2 | Implement `.env` parsing with `dotenv` and `EnvSchema` zod validation |
| M1.3 | Implement `CrawlConfig` loading from YAML with `js-yaml` and `CrawlConfigSchema` |
| M1.4 | Implement URL normalizer: resolve relative URLs, strip fragments, strip query params if configured |
| M1.5 | Implement `DiscoveryEngine`: extract `<a href>`, apply domain filter and deny patterns |
| M1.6 | Implement `BrowserSessionManager` wrapping Playwright async API |
| M1.7 | Implement `CrawlOrchestrator`: BFS queue, `p-queue` concurrency, visited set, depth/page limits |
| M1.8 | Set up `better-sqlite3` DB: `pages`, `controls`, `edges`, `crawl_metadata`, `llm_cache` tables, FTS5 |
| M1.9 | Implement `SQLiteStorageBackend.savePage()` and checkpoint-on-save |
| M1.10 | Write unit tests for URL normalizer, domain filter, `CrawlConfig` validation |
| M1.11 | Integration test: crawl a local 5-page static server, verify all pages stored |

**Exit Criteria:** `sitemap-builder crawl http://localhost:8080` stores all 5 pages in SQLite.

---

### Milestone 2: Authentication Support

| Task | Detail |
|---|---|
| M2.1 | Implement `ManualLoginHandler`: headed Playwright, poll success condition, timeout |
| M2.2 | Implement `BrowserSessionManager.saveState()` and `loadState()` |
| M2.3 | Implement file permission enforcement (`chmod 0o600`) for session file |
| M2.4 | Implement `ScriptedLoginHandler`: parse `LoginStep[]`, execute Playwright actions |
| M2.5 | Implement session validation on reuse (navigate + check success condition) |
| M2.6 | Implement authenticated crawl phase with session injection |
| M2.7 | Integration test: crawl local server with `/login` → `/dashboard` flow |

**Exit Criteria:** Auth pages marked `authRequired: true` in DB after manual login.

---

### Milestone 3: Control Extraction

| Task | Detail |
|---|---|
| M3.1 | Implement `getBoundingClientRect()` JS injection via `page.evaluate()` |
| M3.2 | Implement `DOMExtractor` for all selector groups in FR5.1 |
| M3.3 | Implement label resolution: `aria-label` → `<label>` → `title` → `placeholder` → `innerText` |
| M3.4 | Implement stable selector generation: prefer `data-testid`, `id`, then constructed path |
| M3.5 | Implement XPath generation as fallback |
| M3.6 | Implement control deduplication logic |
| M3.7 | Implement `SQLiteStorageBackend.saveControl()` with upsert |
| M3.8 | Implement `interactionRecipes` execution before extraction |
| M3.9 | Unit tests against static HTML fixture pages for all 15 control types |

**Exit Criteria:** Login form yields username input, password input, submit button with correct fields.

---

### Milestone 4: LLM Multi-Provider and Enrichment

| Task | Detail |
|---|---|
| M4.1 | Define `LLMProvider` TypeScript interface and `CompletionOptions` |
| M4.2 | Implement `OllamaProvider` using `fetch` |
| M4.3 | Implement `OpenAIProvider` using `openai` npm package |
| M4.4 | Implement `AzureOpenAIProvider` using `@azure/openai` |
| M4.5 | Implement `AzureFoundryProvider` using `@azure/ai-projects` + `DefaultAzureCredential` |
| M4.6 | Implement `GoogleProvider` using `@google/genai` |
| M4.7 | Implement `LLMProviderFactory` reading `LLM_PROVIDER` from env |
| M4.8 | Implement `LLM_PROVIDER_FALLBACK` chain |
| M4.9 | Implement `sitemap-builder check-provider` CLI command |
| M4.10 | Implement `SemanticEnrichmentLayer`: page summarization, control normalization |
| M4.11 | Implement LLM cache in `llm_cache` SQLite table with TTL |
| M4.12 | Enable FTS5 virtual tables on `pages` and `controls` |
| M4.13 | Implement `QueryEngine` with all query methods |
| M4.14 | Unit tests for each provider (with mock HTTP responses) |
| M4.15 | Integration test: `LLM_PROVIDER=none` produces valid sitemap with null enrichment fields |

**Exit Criteria:** `findControls({ query: "save" })` returns matches. Switching `LLM_PROVIDER` changes active provider.

---

### Milestone 5: Graph, Exports, and Diff

| Task | Detail |
|---|---|
| M5.1 | Implement `GraphBuilder` using `graphology` DirectedGraph |
| M5.2 | Implement `LINKS_TO`, `CONTAINS`, `NAVIGATES_TO`, `TRIGGERS_MODAL` edge construction |
| M5.3 | Implement `shortestPath` and `allPaths` using `graphology-shortest-path` |
| M5.4 | Implement `JSONExporter` producing `sitemap.json` |
| M5.5 | Implement `DOTExporter` producing `graph.dot` with clusters and auth-page coloring |
| M5.6 | Implement `JSONLExporter` producing `controls.jsonl` |
| M5.7 | Implement `GraphJSONExporter` (graphology native format) |
| M5.8 | Implement snapshot versioning (`crawlId` tagging on all records) |
| M5.9 | Implement `SiteMapDiffer` computing `SiteMapDiff` |
| M5.10 | Implement `diff_summary.txt` text report |
| M5.11 | Implement `sitemap-builder diff` CLI command |
| M5.12 | Integration tests for all exporters |
| M5.13 | Integration tests for diff with two known fixture snapshots |

**Exit Criteria:** AC1-AC13 pass. `graph.dot` opens in Graphviz without errors.

---

### Milestone 6: Incremental Update

| Task | Detail |
|---|---|
| M6.1 | Implement `IncrementalUpdater.detectChanges()`: HEAD requests, ETag/Last-Modified check |
| M6.2 | Implement fallback change detection: compare `document.title` and control count |
| M6.3 | Implement selective re-crawl for changed pages |
| M6.4 | Implement merge strategy: upsert changed pages/controls, set `updatedAt` |
| M6.5 | Auto-compute and store a lightweight diff after every update |
| M6.6 | Implement `sitemap-builder update` CLI command with `--url` and `--depth` flags |
| M6.7 | Integration test: modify one page in local server, run update, verify only that page has new `updatedAt` |

**Exit Criteria:** AC18 and AC19 pass.

---

### Milestone 7: Web UI and WebLLM

| Task | Detail |
|---|---|
| M7.1 | Set up `fastify` server with static file serving from `src/ui/public/` |
| M7.2 | Implement REST API routes (FR8.3) |
| M7.3 | Build History panel: crawl list, metadata display, delete, "New Crawl" modal |
| M7.4 | Integrate `cytoscape.js` + `cytoscape-cose-bilkent` layout |
| M7.5 | Implement PageNode and ControlNode rendering with correct styles |
| M7.6 | Implement edge rendering: solid (LINKS_TO), dashed (NAVIGATES_TO), dotted (CONTAINS), orange-dashed (TRIGGERS_MODAL) |
| M7.7 | Implement graph controls: zoom, fit, layout selector, show/hide ControlNodes, auth-only filter, node search |
| M7.8 | Implement side panel on PageNode click: page details + controls table |
| M7.9 | Implement mini-map overlay |
| M7.10 | Implement right-click path finding: "Set as start" / "Set as end", render highlighted shortest path |
| M7.11 | Implement Page Explorer view: searchable/filterable page table with inline control expansion |
| M7.12 | Implement Control Search view with all filters |
| M7.13 | Implement Diff view: two-crawl selector, columnar diff display, download buttons |
| M7.14 | Integrate `@mlc-ai/web-llm` in browser bundle via `esbuild` |
| M7.15 | Implement WebLLM panel: model selector, download progress bar, chat input, context injection, example prompts |
| M7.16 | Implement "Clear model cache" button |
| M7.17 | Implement `sitemap-builder ui` CLI command |
| M7.18 | Browser automation tests (Playwright) for UI: history loads, graph renders, WebLLM responds |

**Exit Criteria:** AC14-AC17 pass. Graph renders for a 50-page fixture crawl. WebLLM answers a question about the crawl without making network requests.

---

## Project Structure

```
sitemap-builder/
  package.json
  tsconfig.json
  .env.example                         # All supported env vars with comments
  config.example.yaml                  # Crawl config with comments

  src/
    index.ts                           # Public API exports
    builder.ts                         # SiteMapBuilder: orchestrates all phases
    cli.ts                             # commander.js CLI entry point

    config/
      env.ts                           # EnvSchema (zod), Env type, loadEnv()
      crawl.ts                         # CrawlConfigSchema (zod), CrawlConfig type, loadCrawlConfig()

    crawler/
      orchestrator.ts                  # BFS queue, p-queue concurrency, phase transitions
      session.ts                       # Playwright Browser/BrowserContext/Page management
      discovery.ts                     # href extraction, URL normalization, filtering
      incrementalUpdate.ts             # ETag/Last-Modified check, selective re-crawl, merge

    auth/
      base.ts                          # Abstract AuthProvider interface
      manualLogin.ts                   # ManualLoginHandler: headed browser, poll, timeout
      scriptedLogin.ts                 # ScriptedLoginHandler: step execution, MFA pause
      sessionCrypto.ts                 # AES-256-GCM session file encryption (optional)

    extraction/
      domControls.ts                   # DOMExtractor: page.evaluate(), selectors, label resolution
      pageSummary.ts                   # Semantic DOM: headings, landmarks extraction
      semanticEnrichment.ts            # LLM prompt assembly, provider calls, cache, Zod validation

    llm/
      base.ts                          # LLMProvider interface, CompletionOptions
      factory.ts                       # createLLMProvider() factory
      ollama.ts                        # OllamaProvider (fetch)
      openai.ts                        # OpenAIProvider (@npm openai)
      azureOpenAI.ts                   # AzureOpenAIProvider (@azure/openai)
      azureFoundry.ts                  # AzureFoundryProvider (@azure/ai-projects)
      google.ts                        # GoogleProvider (@google/genai)

    graph/
      builder.ts                       # GraphBuilder wrapping graphology DirectedGraph
      paths.ts                         # shortestPath, allPaths using graphology-shortest-path
      exporters/
        json.ts                        # JSONExporter -> sitemap.json
        dot.ts                         # DOTExporter -> graph.dot
        jsonl.ts                       # JSONLExporter -> controls.jsonl
        graphJson.ts                   # GraphJSONExporter -> graph.json (graphology format)

    storage/
      sqlite.ts                        # SQLiteStorageBackend: all DB operations (better-sqlite3)
      schema.ts                        # CREATE TABLE statements, FTS5 setup, migrations
      types.ts                         # DB row types (raw, before mapping to entities)

    search/
      query.ts                         # QueryEngine: findPages, findControls, path queries
      fts.ts                           # FTS5 query builder and BM25 result ranking

    diff/
      differ.ts                        # SiteMapDiffer: compute SiteMapDiff from two crawlIds
      reporter.ts                      # DiffReporter: diff.json and diff_summary.txt

    schemas.ts                         # All exported TypeScript entity types
    utils.ts                           # URL normalization, UUID gen, sha256, file permissions
    errors.ts                          # ConfigError, LoginTimeoutError, LoginStepError, etc.

    ui/
      server.ts                        # Fastify server setup, static serving, route registration
      routes/
        crawls.ts                      # GET /api/crawls, GET /api/crawls/:id
        pages.ts                       # GET /api/crawls/:id/pages, /:pageId
        controls.ts                    # GET /api/crawls/:id/controls
        graph.ts                       # GET /api/crawls/:id/graph
        search.ts                      # GET /api/crawls/:id/search
        diff.ts                        # POST /api/crawls/:a/diff/:b
        paths.ts                       # GET /api/crawls/:id/path
        actions.ts                     # POST /api/crawl, POST /api/crawls/:id/update, DELETE
      public/
        index.html                     # SPA shell
        app.js                         # Bundled browser JS (esbuild output)
        app.webllm.js                  # Bundled WebLLM bundle (separate chunk, lazy-loaded)
        style.css                      # UI styles

  tests/
    setup.ts                           # vitest global setup: local test server fixture
    unit/
      config.test.ts
      urlNormalizer.test.ts
      domExtractor.test.ts
      graphBuilder.test.ts
      differ.test.ts
      queryEngine.test.ts
      llm/
        ollama.test.ts                 # Mock fetch responses
        openai.test.ts
        azureOpenAI.test.ts
        azureFoundry.test.ts
        google.test.ts
    integration/
      crawlPublic.test.ts
      crawlAuthenticated.test.ts
      exporters.test.ts
      diffWorkflow.test.ts
      incrementalUpdate.test.ts
      cli.test.ts
    browser/
      uiHistory.test.ts                # Playwright browser tests for UI
      uiGraph.test.ts
      uiWebLLM.test.ts

  docs/
    README.md                          # Quickstart: install, .env, crawl, open UI
    env-reference.md                   # All .env variables documented
    config-reference.md                # config.yaml reference
    api-reference.md                   # TypeScript API reference
    examples/
      basic-crawl.ts
      query-sitemap.ts
      diff-snapshots.ts
      incremental-update.ts
```

---

## Implementation Guidance

### Node.js Stack (Recommended MVP)

- **Playwright** (Node.js) for browser control and session management.
- **p-queue** for concurrency-limited async crawling.
- **graphology** for in-memory graph operations.
- **better-sqlite3** for storage with FTS5 (synchronous, fast, no async overhead).
- **fastify** for the local web server.
- **cytoscape.js** (browser) for graph visualization.
- **@mlc-ai/web-llm** (browser) for on-device LLM inference in the UI.
- **zod** for all schema validation.
- **pino** for structured logging.
- **commander.js** for CLI.
- **vitest** for testing.
- **tsup** for building CLI/server bundles.
- **esbuild** for bundling browser JS (including WebLLM).

### WebLLM Integration Notes

- WebLLM runs in the browser via WebGPU. It requires Chrome 113+ or Edge 113+.
- The `@mlc-ai/web-llm` package must be bundled separately (it's large) as a lazy-loaded chunk.
- Model weights are downloaded on first use and cached in `CacheStorage`. Subsequent loads are fast.
- The WebLLM provider is only used in the browser UI chat panel. All server-side LLM enrichment uses the configured provider from `.env`.
- For the chat panel, inject the current page's `PageEntity` (or a summarized `sitemap.json`) as system context.

### LLM Provider Priority

When `LLM_PROVIDER=none` but the user wants basic enrichment without cloud APIs: recommend `ollama` with `qwen3:8b` or `phi4-mini` running locally. Document this as the default local-first setup.

---

## Future Enhancements

| Enhancement | Description | v1 Pre-requisite |
|---|---|---|
| Workflow extraction | Detect multi-step flows by observing URL transitions | `TRIGGERS_MODAL` edges already scaffolded |
| Screenshot-grounded maps | Overlay bboxes on screenshots for visual control maps | `screenshotPath` and `bbox` in v1 schema |
| SPA route detection | Intercept `history.pushState` for client-side navigation | `SessionManager` can intercept browser events |
| Agent feedback loop | Record which page/control sequences worked and boost confidence | `confidence` field in v1 schema |
| Replay traces | Store click/fill sequences that led to successful automation | `NAVIGATES_TO` edges with trigger controls |
| Vector search | Embed descriptions and support semantic similarity | `controls.jsonl` directly ingestible by pipelines |
| PostgreSQL backend | Scale beyond SQLite | Abstract `StorageBackend` in v1 |
| Multi-user server mode | Shared team deployment with auth | Out of scope for local-first v1 |
| Python interop | Python binding for the TypeScript library via HTTP API | REST API in v1 enables this without a Python port |

---

## Final Notes

The most important design principle remains: this is an **automation memory layer** for web applications, not just a crawler.

The Node.js stack is chosen because Playwright is a Node.js-native tool, the async model maps naturally to concurrent crawling, and the web UI + WebLLM integration fit naturally in a JavaScript ecosystem. The `.env`-driven multi-provider LLM abstraction ensures the tool works in any infrastructure (local Ollama, enterprise Azure Foundry, or Google Cloud) without code changes.

The v1 priorities:
1. **Stable extraction** with reliable selectors.
2. **Reliable login** — manual mode always works.
3. **Clear typed schemas** (TypeScript + Zod).
4. **Multi-provider LLM** via `.env` with zero code changes to switch.
5. **Usable UI** — history, graph visualization, WebLLM chat.
6. **Incremental updates** — re-crawl only what changed.
