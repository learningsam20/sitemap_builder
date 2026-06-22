import { chromium, Browser, BrowserContext, Page } from 'playwright';
import * as fs from 'fs';
import { setFilePermissions } from '../utils.js';

export class BrowserSessionManager {
  private browser: Browser | null = null;

  async launch(headed: boolean): Promise<void> {
    if (!this.browser) {
      this.browser = await chromium.launch({ headless: !headed });
    }
  }

  async newPage(sessionState?: object): Promise<{context: BrowserContext, page: Page}> {
    if (!this.browser) await this.launch(false);
    
    const contextOpts = sessionState ? { storageState: sessionState as any } : {};
    const context = await this.browser!.newContext(contextOpts);
    const page = await context.newPage();
    return { context, page };
  }

  async saveState(context: BrowserContext, filePath: string): Promise<void> {
    const state = await context.storageState();
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
    setFilePermissions(filePath, 0o600);
  }

  async loadState(filePath: string): Promise<object | null> {
    if (fs.existsSync(filePath)) {
      try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch (e) {
        console.warn('Failed to parse session state', e);
      }
    }
    return null;
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
