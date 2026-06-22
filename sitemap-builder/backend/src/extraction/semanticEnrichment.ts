import { LLMProvider } from '../llm/base.js';
import { SQLiteStorageBackend } from '../storage/sqlite.js';
import { Env } from '../config/env.js';
import { PageEntity, ControlEntity } from '../schemas.js';
import { z } from 'zod';
import { sha256 } from '../utils.js';

const PageSummarySchema = z.object({
  pagePurpose: z.string(),
  functionalityCategory: z.enum(['dashboard','form','list_view','detail_view','settings','auth','navigation','report','search','admin','other']).catch('other'),
  keyAttributes: z.array(z.object({
    name: z.string(),
    description: z.string()
  })).optional(),
  primaryActions: z.array(z.string()),
  preconditions: z.array(z.string()),
  destructiveActions: z.array(z.string())
});

export class SemanticEnrichmentLayer {
  constructor(
    private provider: LLMProvider,
    private db: SQLiteStorageBackend,
    private env: Env
  ) {}

  async enrichPage(page: PageEntity, controls: ControlEntity[]): Promise<Partial<PageEntity>> {
    if (this.env.LLM_PROVIDER === 'none') return {};
    
    const input = `URL: ${page.url}\nTitle: ${page.title}\nHeadings: ${page.contentSummary}\nControls: ${controls.slice(0,20).map(c => `${c.label || c.type} (${c.action})`).join(', ')}`;
    const system = `You are a UI analysis assistant. Return ONLY valid JSON with these exact keys:
{
  "pagePurpose": "<single sentence>",
  "functionalityCategory": "<one of: dashboard|form|list_view|detail_view|settings|auth|navigation|report|search|admin|other>",
  "keyAttributes": [{"name": "<attribute name>", "description": "<brief description>"}],
  "primaryActions": ["<up to 5 action strings>"],
  "preconditions": ["<strings, empty array if none>"],
  "destructiveActions": ["<control labels that delete/reset/remove>"]
}
For keyAttributes, extract 2-3 key attributes of the page content/purpose.`;

    const hash = sha256(this.provider.name + this.provider.model + input + system);
    const cached = this.db.getLLMCache(hash, this.env.LLM_CACHE_TTL_HOURS);
    
    let jsonStr = cached;
    if (!jsonStr) {
      jsonStr = await this.provider.complete(input, system, { responseFormat: 'json_object', temperature: this.env.LLM_TEMPERATURE });
      this.db.setLLMCache(hash, jsonStr);
    }
    
    try {
      const parsed = JSON.parse(jsonStr);
      const validated = PageSummarySchema.parse(parsed);
      return {
        functionalitySummary: validated.pagePurpose,
        functionalityCategory: validated.functionalityCategory,
        keyAttributes: validated.keyAttributes,
        primaryActions: validated.primaryActions,
        preconditions: validated.preconditions,
        destructiveActions: validated.destructiveActions
      };
    } catch (e) {
      console.warn(`[Enrichment] Failed to parse page summary for ${page.url}`, e);
      return {};
    }
  }

  async normalizeControl(control: ControlEntity, page: PageEntity): Promise<{normalizedAction: string, confidence: number}> {
    if (this.env.LLM_PROVIDER === 'none') return { normalizedAction: control.action, confidence: 1 };
    
    const input = `Label="${control.label || control.type}", Page purpose="${page.functionalitySummary || page.title}", Nearby text="${control.nearbyText || ''}"`;
    const system = `Classify this UI control into exactly one of:
submit_form | navigate | open_modal | open_drawer | trigger_download | trigger_upload | delete_record | create_record | edit_record | toggle_setting | expand_section | search | filter | sort | paginate | logout | other
Return only the classification string.`;

    const hash = sha256(this.provider.name + this.provider.model + input + system);
    const cached = this.db.getLLMCache(hash, this.env.LLM_CACHE_TTL_HOURS);
    
    let result = cached;
    if (!result) {
      result = await this.provider.complete(input, system, { temperature: this.env.LLM_TEMPERATURE });
      this.db.setLLMCache(hash, result);
    }
    
    const cleanAction = result.trim().toLowerCase().replace(/[^a-z_]/g, '');
    return { normalizedAction: cleanAction || 'other', confidence: cached ? 1.0 : 0.8 };
  }

  async enrichAllPages(crawlId: string): Promise<void> {
    if (this.env.LLM_PROVIDER === 'none') return;
    
    const pages = this.db.getAllPages(crawlId).filter(p => !p.functionalitySummary && p.status === 'success');
    let processed = 0;
    const total = pages.length;
    for (const page of pages) {
      processed++;
      let pathName = page.url;
      try { pathName = new URL(page.url).pathname; } catch (e) {}
      this.db.updateCrawlMetadata(crawlId, { 
        currentAction: `Enriching ${processed}/${total}: ${pathName}`
      });
      const controls = this.db.getControls(crawlId, page.pageId);
      const enriched = await this.enrichPage(page, controls);
      if (Object.keys(enriched).length > 0) {
        this.db.updatePage(page.pageId, enriched);
      }
      
      for (const control of controls.filter(c => c.action === 'click')) {
        const norm = await this.normalizeControl(control, { ...page, ...enriched } as PageEntity);
        this.db.updateControl(control.controlId, norm);
      }
    }
  }
}
