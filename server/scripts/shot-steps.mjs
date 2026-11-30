import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-004.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 900 } });
const p = await ctx.newPage();
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.fill('#handle', 'seat4'); await p.click('#reg'); await p.waitForTimeout(2000);
await p.click('#claim');
for (let i = 0; i < 40; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) break;
  await p.waitForTimeout(1500);
}
await p.waitForTimeout(1500);
await p.screenshot({ path: 'shot-steps.png' });
console.log(await p.evaluate(() => document.querySelector('.tabs')?.innerText.replace(/\n/g, ' | ')));
await b.close();
