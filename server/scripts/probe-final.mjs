import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-016.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 950 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 120)));
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('#handle', { timeout: 25000 });
await p.fill('#handle', 'seat15c');
await p.click('#reg');
await p.waitForSelector('#claim', { timeout: 15000 });
const t0 = Date.now();
await p.click('#claim');
await p.waitForSelector('.nyan', { timeout: 8000 });
console.log('cat up after', Date.now() - t0, 'ms');
let funded = false;
for (let i = 0; i < 40; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) { funded = true; break; }
  await p.waitForTimeout(1500);
}
console.log('funded:', funded, 'after', Date.now() - t0, 'ms');
await p.waitForTimeout(1500);
console.log('tabs:', await p.evaluate(() => document.querySelector('.tabs')?.innerText.replace(/\n/g, ' | ') || 'none'));
await p.screenshot({ path: 'shot-final.png', fullPage: true });
await b.close();
