import type { Page } from 'playwright';
import type { ControlEntity } from '../schemas.js';
import type { CrawlConfig } from '../config/crawl.js';
import { generateId } from '../utils.js';

type PlaywrightPage = Page;

interface RawElement {
  selector: string;
  xpath: string;
  tag: string;
  type: string;
  role: string;
  ariaLabel: string | null;
  labelText: string | null;
  title: string | null;
  placeholder: string | null;
  innerText: string | null;
  href: string | null;
  visible: boolean;
  enabled: boolean;
  bbox: { x: number; y: number; width: number; height: number } | null;
  nearbyText: string;
  section: string | null;
  dataTestId: string | null;
  id: string | null;
  name: string | null;
  ariaControls: string | null;
  ariaHasPopup: string | null;
}

/**
 * Maps HTML element tag + type to a semantic action.
 */
function resolveAction(tag: string, type: string, role: string): string {
  if (tag === 'a') return 'navigate';
  if (tag === 'button' || role === 'button') return 'click';
  if (type === 'submit') return 'click';
  if (type === 'reset') return 'click';
  if (tag === 'input' && ['text', 'search', 'email', 'url', 'number', 'tel'].includes(type)) return 'type';
  if (type === 'password') return 'type';
  if (tag === 'textarea') return 'type';
  if (tag === 'select' || role === 'combobox' || role === 'listbox') return 'select';
  if (type === 'checkbox' || role === 'checkbox') return 'toggle';
  if (type === 'radio' || role === 'radio') return 'toggle';
  if (type === 'file') return 'upload';
  if (role === 'tab') return 'click';
  if (role === 'menuitem' || role === 'menuitemcheckbox' || role === 'menuitemradio') return 'click';
  if (role === 'searchbox') return 'type';
  return 'click';
}

/**
 * Maps a raw element to a control type string.
 */
function resolveType(tag: string, type: string, role: string): string {
  if (tag === 'a') return 'link';
  if (type === 'password') return 'password';
  if (type === 'checkbox') return 'checkbox';
  if (type === 'radio') return 'radio';
  if (type === 'file') return 'file-upload';
  if (type === 'date' || type === 'datetime-local') return 'date-picker';
  if (type === 'search' || role === 'searchbox') return 'search';
  if (tag === 'select' || role === 'combobox' || role === 'listbox') return 'select';
  if (tag === 'textarea') return 'textarea';
  if (tag === 'input') return 'input';
  if (tag === 'button' || role === 'button') return 'button';
  if (role === 'tab') return 'tab';
  if (role === 'menuitem' || role === 'menuitemcheckbox' || role === 'menuitemradio') return 'menu-item';
  return tag;
}

/**
 * Resolves the ARIA role for an element.
 */
function resolveRole(tag: string, type: string, explicitRole: string | null): string {
  if (explicitRole) return explicitRole;
  if (tag === 'button' || type === 'button' || type === 'submit' || type === 'reset') return 'button';
  if (tag === 'a') return 'link';
  if (tag === 'input') {
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'search') return 'searchbox';
    return 'textbox';
  }
  if (tag === 'select') return 'combobox';
  if (tag === 'textarea') return 'textbox';
  return tag;
}

export class DOMExtractor {
  private readonly config: CrawlConfig;

  constructor(config: CrawlConfig) {
    this.config = config;
  }

  async extract(
    page: PlaywrightPage
  ): Promise<Omit<ControlEntity, 'crawlId' | 'pageId'>[]> {
    const baseUrl = page.url();

    // Inject extraction logic into the page
    const rawElements = await page.evaluate((includeHidden: boolean) => {
      // Provide dummy __name for esbuild transpilation within Playwright
      if (typeof (window as any).__name === 'undefined') {
        (window as any).__name = (func: any, name: string) => func;
      }

      const CONTROL_SELECTORS = [
        'a[href]',
        'button',
        'input[type="button"]',
        'input[type="submit"]',
        'input[type="reset"]',
        '[role="button"]',
        'input[type="text"]',
        'input[type="search"]',
        'input[type="email"]',
        'input[type="url"]',
        'input[type="number"]',
        'input[type="tel"]',
        'input[type="password"]',
        'input[type="checkbox"]',
        '[role="checkbox"]',
        'input[type="radio"]',
        '[role="radio"]',
        'select',
        '[role="combobox"]',
        '[role="listbox"]',
        'textarea',
        '[role="tab"]',
        '[role="menuitem"]',
        '[role="menuitemcheckbox"]',
        '[role="menuitemradio"]',
        '[aria-haspopup]',
        '[aria-controls]',
        '[role="searchbox"]',
        '[aria-label*="page"]',
        '[aria-label*="next"]',
        '[aria-label*="previous"]',
        'input[type="date"]',
        'input[type="datetime-local"]',
        'input[type="file"]',
      ];

      const seen = new Set<Element>();
      const results: unknown[] = [];

      function buildCSSPath(el: Element): string {
        const parts: string[] = [];
        let current: Element | null = el;
        while (current && current !== document.body) {
          const parent: HTMLElement | null = current.parentElement;
          if (!parent) break;
          const siblings = Array.from(parent.children).filter(
            (c: Element) => c.tagName === current!.tagName
          );
          const idx = siblings.indexOf(current as HTMLElement);
          const tagName = current.tagName.toLowerCase();
          if (siblings.length > 1) {
            parts.unshift(`${tagName}:nth-of-type(${idx + 1})`);
          } else {
            parts.unshift(tagName);
          }
          current = parent;
        }
        return parts.join(' > ');
      }

      function buildSelector(el: HTMLElement): string {
        const testId = el.getAttribute('data-testid');
        if (testId) return `[data-testid="${CSS.escape(testId)}"]`;
        if (el.id) return `#${CSS.escape(el.id)}`;
        const ariaLabel = el.getAttribute('aria-label');
        if (ariaLabel) return `[aria-label="${ariaLabel.replace(/"/g, '\\"')}"]`;
        const name = el.getAttribute('name');
        if (name) return `[name="${CSS.escape(name)}"]`;
        return buildCSSPath(el);
      }

      function buildXPath(el: Element): string {
        const parts: string[] = [];
        let current: Element | null = el;
        while (current && current !== document.documentElement) {
          const parent: HTMLElement | null = current.parentElement;
          if (!parent) break;
          const siblings = Array.from(parent.children).filter(
            (c: Element) => c.tagName === current!.tagName
          );
          const idx = siblings.indexOf(current as HTMLElement) + 1;
          parts.unshift(`${current.tagName.toLowerCase()}[${idx}]`);
          current = parent;
        }
        return '//' + parts.join('/');
      }

      function getLabelText(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string | null {
        const id = el.id;
        if (id) {
          const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
          if (label) return label.textContent?.trim() ?? null;
        }
        const parentLabel = el.closest('label');
        if (parentLabel) {
          return parentLabel.textContent?.trim() ?? null;
        }
        return null;
      }

      function getNearestLandmarkLabel(el: Element): string | null {
        const landmarks = ['main', 'nav', 'aside', 'header', 'footer', 'section', 'article', '[role="main"]', '[role="navigation"]', '[role="complementary"]', '[role="banner"]', '[role="region"]'];
        let current: Element | null = el.parentElement;
        while (current) {
          for (const lm of landmarks) {
            if (current.matches(lm)) {
              return current.getAttribute('aria-label') ?? current.getAttribute('aria-labelledby') ?? null;
            }
          }
          current = current.parentElement;
        }
        return null;
      }

      function getNearbyText(el: Element): string {
        const parent = el.parentElement;
        if (!parent) return '';
        const text = (parent.textContent ?? '').trim().replace(/\s+/g, ' ');
        return text.slice(0, 100);
      }

      for (const selector of CONTROL_SELECTORS) {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          if (seen.has(el)) continue;
          seen.add(el);

          const htmlEl = el as HTMLElement;
          const rect = el.getBoundingClientRect();
          const isVisible = rect.width > 0 && rect.height > 0 && htmlEl.style.visibility !== 'hidden' && htmlEl.style.display !== 'none';

          if (!includeHidden && !isVisible) continue;

          const inputEl = el as HTMLInputElement;
          const tag = el.tagName.toLowerCase();
          const type = inputEl.type?.toLowerCase() ?? '';
          const role = el.getAttribute('role') ?? '';
          const ariaLabel = el.getAttribute('aria-label');
          const title = el.getAttribute('title');
          const placeholder = inputEl.placeholder ?? null;
          const innerText = htmlEl.innerText?.trim().slice(0, 80) ?? null;
          const labelText = getLabelText(el as HTMLInputElement);
          const dataTestId = el.getAttribute('data-testid');
          const id = el.id || null;
          const name = (el as HTMLInputElement).name || null;
          const ariaControls = el.getAttribute('aria-controls');
          const ariaHasPopup = el.getAttribute('aria-haspopup');

          let href: string | null = null;
          if (tag === 'a') {
            href = (el as HTMLAnchorElement).href || null;
          }

          results.push({
            selector: buildSelector(htmlEl),
            xpath: buildXPath(el),
            tag,
            type,
            role,
            ariaLabel,
            labelText,
            title,
            placeholder,
            innerText,
            href,
            visible: isVisible,
            enabled: !inputEl.disabled,
            bbox: isVisible ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
            nearbyText: getNearbyText(el),
            section: getNearestLandmarkLabel(el),
            dataTestId,
            id,
            name,
            ariaControls,
            ariaHasPopup,
          });
        }
      }

      return results;
    }, this.config.includeHidden) as RawElement[];

    // Deduplicate by selector, then by (role, label, section) triple
    const bySelector = new Map<string, RawElement>();
    for (const el of rawElements) {
      const existing = bySelector.get(el.selector);
      if (!existing) {
        bySelector.set(el.selector, el);
      } else {
        // Keep the one with more populated fields
        const existingScore = Object.values(existing).filter(Boolean).length;
        const newScore = Object.values(el).filter(Boolean).length;
        if (newScore > existingScore) {
          bySelector.set(el.selector, el);
        }
      }
    }

    // Convert to ControlEntity
    const controls: Omit<ControlEntity, 'crawlId' | 'pageId'>[] = [];

    for (const el of bySelector.values()) {
      const role = resolveRole(el.tag, el.type, el.role || null);
      const type = resolveType(el.tag, el.type, role);
      const action = resolveAction(el.tag, el.type, role);

      // Resolve label priority: aria-label > label > title > placeholder > innerText
      const label =
        el.ariaLabel?.trim() ||
        el.labelText?.trim() ||
        el.title?.trim() ||
        el.placeholder?.trim() ||
        el.innerText?.trim() ||
        undefined;

      // Resolve href for links
      let href: string | undefined;
      if (el.href) {
        try {
          href = new URL(el.href, baseUrl).toString();
        } catch {
          href = el.href;
        }
      }

      controls.push({
        controlId: generateId(),
        selector: el.selector,
        xpath: el.xpath || undefined,
        role,
        type,
        label,
        action,
        visible: el.visible,
        enabled: el.enabled,
        href,
        bbox: el.bbox ?? undefined,
        nearbyText: el.nearbyText || undefined,
        section: el.section ?? undefined,
      });
    }

    return controls;
  }
}
