import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 2 })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.waitForTimeout(600);
console.log('title:', await p.title(), '| url:', p.url());
await p.screenshot({ path: 'root.png', clip: { x: 0, y: 0, width: 1100, height: 780 } });
await b.close();
