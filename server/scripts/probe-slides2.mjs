import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 980, height: 860 } })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); });
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
try {
  await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
} catch (e) {
  console.log('bar never shown; start text:', await p.$eval('#start', (x) => x.textContent), '| err:', await p.$eval('#err', (x) => x.textContent));
}
await p.waitForTimeout(1500);
const box = await p.evaluate(() => { const b = document.getElementById('bar').getBoundingClientRect(); return [Math.round(b.y), Math.round(b.height)]; });
console.log('bar y/h:', JSON.stringify(box));
await p.screenshot({ path: 'slide-1b.png' });
await p.click('#next');
await p.waitForTimeout(500);
await p.screenshot({ path: 'slide-2b.png' });
console.log('errors:', errs.slice(0, 2));
await b.close();
