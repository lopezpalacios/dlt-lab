import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-006.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 1200 } });
const p = await ctx.newPage();
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3500);
await p.fill('#handle', 'seat6'); await p.click('#reg'); await p.waitForTimeout(2500);
await p.click('#claim');
for (let i = 0; i < 40; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) break;
  await p.waitForTimeout(1500);
}
await p.waitForTimeout(2000);
await p.click('[data-tab="factory"]');
await p.waitForTimeout(2500);
const st = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
console.log('seat address:', seat.address);
console.log('lab wallet  :', st.me.labWallet);
const w = await p.evaluate(() => fetch('/api/wallet?address=' + document.querySelector('#wRefresh').closest('.card').querySelector('b').textContent).catch(() => null));
console.log('eth on card :', await p.$eval('#wEth', e => e.textContent).catch(() => 'missing'));
await p.screenshot({ path: 'shot-wallet2.png', fullPage: true });
await b.close();
