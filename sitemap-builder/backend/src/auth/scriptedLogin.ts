import { Page } from 'playwright';
import { AuthConfig } from '../config/crawl.js';
import { LoginStepError, LoginVerificationError } from '../errors.js';
import { maskPassword } from '../utils.js';

export class ScriptedLoginHandler {
  async login(page: Page, config: AuthConfig): Promise<void> {
    console.log(`[Auth] Starting scripted login sequence (${config.steps.length} steps)...`);
    
    for (let i = 0; i < config.steps.length; i++) {
      const step = config.steps[i];
      const safeVal = step.selector && step.selector.toLowerCase().includes('password') ? maskPassword(step.value || '') : step.value;
      console.log(`[Auth] Step ${i+1}/${config.steps.length}: ${step.action} ${step.selector || ''} ${safeVal || ''}`);
      
      try {
        switch (step.action) {
          case 'navigate':
            if (step.value) await page.goto(step.value, { waitUntil: 'networkidle', timeout: step.timeoutMs });
            break;
          case 'fill':
            if (step.selector && step.value) await page.fill(step.selector, step.value, { timeout: step.timeoutMs });
            break;
          case 'click':
            if (step.selector) await page.click(step.selector, { timeout: step.timeoutMs });
            break;
          case 'waitForSelector':
            if (step.selector) await page.waitForSelector(step.selector, { timeout: step.timeoutMs, state: 'visible' });
            break;
          case 'waitForURL':
            if (step.value) await page.waitForURL(`**/*${step.value}*`, { timeout: step.timeoutMs });
            break;
          case 'pressKey':
            if (step.value) await page.keyboard.press(step.value);
            break;
          case 'waitSeconds':
            if (step.value) await page.waitForTimeout(parseInt(step.value) * 1000);
            break;
        }
      } catch (e: any) {
        throw new LoginStepError(`Login step ${i+1} failed: ${e.message}`, i, step.selector);
      }
    }
    
    if (config.mfaPause) {
       console.log(`[Auth] Pausing for MFA. Complete it in the browser.`);
       // We'd need a headed browser for this. We assume the orchestrator passed a headed page if mfaPause is true.
       await page.waitForTimeout(30000); // Wait 30s for MFA
    }
    
    // Verify
    const url = page.url();
    let verified = false;
    
    if (!config.successUrlContains && !config.successSelector) {
      verified = true; // No conditions provided
    } else {
      if (config.successUrlContains && url.includes(config.successUrlContains)) verified = true;
      if (config.successSelector) {
         const isVis = await page.isVisible(config.successSelector).catch(() => false);
         if (isVis) verified = true;
      }
    }
    
    if (!verified) {
       throw new LoginVerificationError(`Scripted login completed but success condition not met.`);
    }
    
    console.log(`[Auth] Scripted login successful.`);
  }
}
