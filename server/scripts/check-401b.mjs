import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const t0 = Date.now();
p.on('response', (r) => {
  if (r.url().includes('/api/') && r.status() >= 400) console.log(`+${Date.now() - t0}ms ${r.status()} ${r.url().replace('https://dlt-lab.academy', '')}`);
});
await p.goto('https://dlt-lab.academy/', { waitUntil: 'networkidle' });
await p.click('#next');
await p.waitForTimeout(500);
await p.check('#ack');
console.log('start clicked at +' + (Date.now() - t0) + 'ms');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 120000 });
console.log('wallet ready at +' + (Date.now() - t0) + 'ms');
await p.waitForTimeout(8000);
console.log('done');
await b.close();
