import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.mouse.move(5, 5);
await p.waitForFunction(() => window.LAB_FLOW && document.querySelector('#flow3d canvas'), { timeout: 20000 });
await p.evaluate(() => document.querySelector('.flowstage').scrollIntoView({ block: 'center' }));
const box = await p.evaluate(() => { const r = document.querySelector('.flowstage').getBoundingClientRect(); return { x: 0, y: Math.max(0, Math.round(r.y) - 8), width: 1000, height: Math.min(380, Math.round(r.height) + 30) }; });
for (let i = 0; i < 6; i++) {
  await p.waitForTimeout(700);
  await p.screenshot({ path: `flowframe-${i}.png`, clip: box });
}
await b.close();
