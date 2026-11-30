import { chromium } from 'playwright-core';
import fs from 'node:fs';
const seat = JSON.parse(fs.readFileSync('paper/seat-015.txt', 'utf8'));
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1000, height: 900 } });
const p = await ctx.newPage();
p.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 140)));
p.on('response', async (r) => {
  if (r.url().includes('/api/register') || r.url().includes('/api/faucet')) {
    console.log('resp', r.status(), r.url().replace('https://dlt.kameloso.com', ''), (await r.text().catch(() => '')).slice(0, 120));
  }
});
await p.goto(seat.url, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(3500);
await p.fill('#handle', 'seat15b');
await p.click('#reg');
await p.waitForTimeout(3000);
console.log('view:', (await p.evaluate(() => document.getElementById('view')?.innerText || '')).slice(0, 90).replace(/\n/g, ' / '));
const btn = await p.$('#claim');
console.log('claim button:', Boolean(btn));
if (btn) {
  await p.click('#claim');
  await p.waitForTimeout(2500);
  console.log('nyan:', Boolean(await p.$('.nyan')));
}
await p.screenshot({ path: 'shot-diag2.png' });
await b.close();
