import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const t0 = Date.now();
p.on('response', (r) => {
  if (r.url().includes('/api/') && r.status() >= 400) console.log(`+${Date.now() - t0}ms ${r.status()} ${r.url().replace('https://dlt-lab.academy', '')}`);
});
await p.goto('https://dlt-lab.academy/', { waitUntil: 'networkidle' });
await p.waitForTimeout(8000);
console.log('--- idle done, no wallet created. bar hidden:', await p.evaluate(() => document.getElementById('bar').hidden));
await b.close();
