import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
await next(); await next();
await p.evaluate(() => document.getElementById('flow3d3').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(900);
const box = await p.evaluate(() => { const r = document.getElementById('flow3d3').getBoundingClientRect(); return { x: 0, y: Math.max(0, Math.round(r.y) - 6), width: 1000, height: Math.min(330, Math.round(r.height) + 24) }; });
for (let i = 0; i < 5; i++) {
  await p.waitForTimeout(450);
  await p.screenshot({ path: `swap-${i}.png`, clip: box });
}
await b.close();
