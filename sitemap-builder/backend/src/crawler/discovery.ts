import { Page as PlaywrightPage } from 'playwright';
import { CrawlConfig } from '../config/crawl.js';
import { normalizeUrl, domainOf, isUrlInDomains } from '../utils.js';

export class DiscoveryEngine {
  async extractLinks(page: PlaywrightPage, baseUrl: string, config: CrawlConfig): Promise<string[]> {
    const hrefs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('a[href]'))
        .map(a => (a as HTMLAnchorElement).getAttribute('href') || '')
        .filter(h => h && !h.startsWith('javascript:') && !h.startsWith('mailto:') && !h.startsWith('tel:'));
    });

    const uniqueValidUrls = new Set<string>();
    
    for (const href of hrefs) {
      try {
        const resolved = normalizeUrl(href, baseUrl, !config.includeQueryParams);
        
        // Check allowed domains
        if (config.allowedDomains && config.allowedDomains.length > 0) {
          if (!isUrlInDomains(resolved, config.allowedDomains)) continue;
        } else {
          // Default: only same domain as seed
          if (domainOf(resolved) !== domainOf(baseUrl)) continue;
        }
        
        // Check denied patterns
        let denied = false;
        if (config.deniedUrlPatterns) {
          for (const pattern of config.deniedUrlPatterns) {
            if (new RegExp(pattern).test(resolved)) {
              denied = true; break;
            }
          }
        }
        if (denied) continue;
        
        uniqueValidUrls.add(resolved);
      } catch (e) {
        // Invalid URL, skip
      }
    }
    
    return Array.from(uniqueValidUrls);
  }
}
