import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(`[Error] ${msg.text()}`);
    } else if (msg.type() === 'warning') {
      console.log(`[Warn] ${msg.text()}`);
    } else {
      console.log(`[Log] ${msg.text()}`);
    }
  });

  page.on('pageerror', exception => {
    console.log(`[Uncaught Exception] ${exception}`);
  });

  try {
    await page.goto('http://localhost:5173/history', { waitUntil: 'networkidle' });
    console.log('Page loaded successfully');
  } catch (e) {
    console.error('Failed to load page', e);
  }
  
  await browser.close();
})();
