import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-003.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 820 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('pageerror:', e.message.slice(0, 120)));
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3000);
await p.fill('#handle', 'seat002');
await p.click('#reg');
await p.waitForTimeout(2500);
await p.screenshot({ path: 'shot-faucet.png' });
await p.click('#claim');
for (let i = 0; i < 40; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) break;
  await p.waitForTimeout(1500);
}
await p.waitForTimeout(1500);
const st = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
console.log('funded:', st.me.funded, '| lab:', (Number(st.me.lab) / 1e18).toFixed(0), '| txs:', (st.me.txs || []).length);
await p.screenshot({ path: 'shot-funded.png' });
await b.close();
