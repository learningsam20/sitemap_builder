import { Page as PlaywrightPage } from 'playwright';

export async function extractPageSummary(page: PlaywrightPage): Promise<{headings: string[], landmarks: string[], contentSummary: string}> {
  return await page.evaluate(() => {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4'))
      .map(el => (el as HTMLElement).innerText.trim())
      .filter(t => t.length > 0);
      
    const landmarks = Array.from(document.querySelectorAll('[role="banner"], [role="navigation"], [role="main"], [role="complementary"], [role="contentinfo"], [role="search"], [role="region"], header, nav, main, aside, footer'))
      .map(el => el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.tagName.toLowerCase())
      .filter(l => l && l.length > 0);
      
    const mainContent = document.querySelector('main') || document.body;
    let contentSummary = mainContent.innerText.replace(/\s+/g, ' ').trim().substring(0, 500);
    
    return {
      headings: Array.from(new Set(headings)),
      landmarks: Array.from(new Set(landmarks)),
      contentSummary
    };
  });
}
