import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-015.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 950 } });
const p = await ctx.newPage();
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.fill('#handle', 'seat14'); await p.click('#reg'); await p.waitForTimeout(2000);
const t0 = Date.now();
await p.click('#claim');
await p.waitForTimeout(1500);
console.log('cat showing:', await p.$eval('.nyan', () => true).catch(() => false));
let funded = false;
for (let i = 0; i < 40; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) { funded = true; break; }
  await p.waitForTimeout(1500);
}
console.log('funded:', funded, 'after', Date.now() - t0, 'ms');
await p.waitForTimeout(1500);
await p.screenshot({ path: 'shot-flow.png', fullPage: true });
console.log('tabs:', await p.evaluate(() => document.querySelector('.tabs')?.innerText.replace(/\n/g, ' | ') || 'none'));
await b.close();
