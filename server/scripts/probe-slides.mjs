import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 980, height: 860 }, deviceScaleFactor: 1 })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.screenshot({ path: 'slide-0.png' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 120000 });
await p.waitForTimeout(1200);
const title = async () => (await p.$eval('.slide.on h2, .slide.on h1', (e) => e.textContent)).trim();
console.log('after start:', await title());
await p.screenshot({ path: 'slide-1.png' });
for (const n of [2, 3, 4]) {
  await p.click('#next');
  await p.waitForTimeout(400);
  console.log('slide', n, await title());
  await p.screenshot({ path: `slide-${n}.png` });
}
await p.click('#next');
await p.waitForTimeout(300);
console.log('slide 5', await title());
await p.screenshot({ path: 'slide-5.png' });
console.log('nav disabled at end:', await p.$eval('#next', (e) => e.disabled));
console.log('errors:', errs.slice(0, 2));
await b.close();
