import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-012.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 900 } });
const p = await ctx.newPage();
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.fill('#handle', 'seat12'); await p.click('#reg'); await p.waitForTimeout(2000);
const t0 = Date.now();
await p.click('#claim');
// wait for the POST to settle by watching for the button/cat transition
let posted = 0;
for (let i = 0; i < 30; i++) {
  const txt = await p.evaluate(() => document.body.innerText);
  if (!txt.includes('Claiming, about')) { posted = Date.now() - t0; break; }
  await p.waitForTimeout(500);
}
await p.screenshot({ path: 'shot-claiming.png' });
console.log('ui released after', posted, 'ms');
let fundedAfter = null;
for (let i = 0; i < 60; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) { fundedAfter = Date.now() - t0; break; }
  await p.waitForTimeout(2000);
}
console.log('funded after', fundedAfter, 'ms');
await p.screenshot({ path: 'shot-claimed.png', fullPage: true });
await b.close();
