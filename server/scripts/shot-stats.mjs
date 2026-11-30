import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1000, height: 1200 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 140)));
await p.goto('https://dlt.kameloso.com/stats', { waitUntil: 'networkidle' });
await p.waitForTimeout(2500);
console.log('kpis:', await p.$$eval('.kpi', (n) => n.length));
await p.screenshot({ path: 'stats.png', fullPage: true });
await b.close();
