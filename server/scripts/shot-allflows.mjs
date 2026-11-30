import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 140)));
p.on('console', (m) => { if (m.type() === 'error' && !/401|404/.test(m.text())) console.log('console', m.text().slice(0, 120)); });
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.mouse.move(5, 5);
await p.waitForTimeout(1200);
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
for (const [n, id] of [[1,'flow3d'],[2,'flow3d2'],[3,'flow3d3'],[4,'flow3d4']]) {
  if (n > 1) await next();
  await p.waitForTimeout(2600);
  const ok = await p.$eval('#' + id + ' canvas', () => true).catch(() => false);
  console.log('act', n, 'canvas:', ok);
  await p.waitForTimeout(900);
  const st = await p.$('#' + id);
  await st.scrollIntoViewIfNeeded();
  await p.waitForTimeout(1900);
  const box = await p.evaluate((sid) => { const r = document.getElementById(sid).getBoundingClientRect(); return { x: 0, y: Math.max(0, Math.round(r.y) - 8), width: 1000, height: Math.min(360, Math.round(r.height) + 30) }; }, id);
  await p.screenshot({ path: `flow-act${n}.png`, clip: box });
}
await b.close();
