import { Page } from 'playwright';
import { AuthConfig } from '../config/crawl.js';
import { LoginTimeoutError } from '../errors.js';
import { sleep } from '../utils.js';

export class ManualLoginHandler {
  async login(page: Page, config: AuthConfig): Promise<void> {
    if (config.loginUrl) {
      await page.goto(config.loginUrl, { waitUntil: 'networkidle' });
    }
    
    console.log(`[Auth] Manual login required. Please interact with the browser window.`);
    console.log(`[Auth] Waiting for success condition (timeout: ${config.timeoutSeconds}s)...`);
    
    const startTime = Date.now();
    const timeoutMs = config.timeoutSeconds * 1000;
    
    while (Date.now() - startTime < timeoutMs) {
      const url = page.url();
      if (config.successUrlContains && url.includes(config.successUrlContains)) {
        console.log(`[Auth] Success URL condition met: ${url}`);
        return;
      }
      
      if (config.successSelector) {
        try {
          const isVisible = await page.isVisible(config.successSelector);
          if (isVisible) {
             console.log(`[Auth] Success selector condition met: ${config.successSelector}`);
             return;
          }
        } catch (e) {
          // ignore
        }
      }
      
      await sleep(2000);
    }
    
    throw new LoginTimeoutError(`Manual login timed out after ${config.timeoutSeconds}s`);
  }
}
