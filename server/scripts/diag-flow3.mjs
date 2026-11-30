import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 } })).newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
await next(); await next();
await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(() => {
  const c = document.getElementById('flow3d3');
  return {
    ready: c.dataset.ready || null,
    canvas: Boolean(c.querySelector('canvas')),
    w: c.clientWidth, h: c.clientHeight,
    hasFlow: typeof window.LAB_FLOW,
  };
})));
await b.close();
