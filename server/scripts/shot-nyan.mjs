import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-010.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 900 } });
const p = await ctx.newPage();
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.fill('#handle', 'seat7'); await p.click('#reg'); await p.waitForTimeout(2200);
await p.click('#claim');
await p.waitForTimeout(1800);
await p.screenshot({ path: 'shot-nyan.png' });
console.log('cat visible:', await p.$eval('.nyan', e => Boolean(e)).catch(() => false));
for (let i = 0; i < 40; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) { console.log('funded after', i * 1.5, 's'); break; }
  await p.waitForTimeout(1500);
}
await b.close();
