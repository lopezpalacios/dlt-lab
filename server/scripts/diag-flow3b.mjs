import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle'] });
const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 } })).newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 240)));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1500);
console.log('act1 ready:', await p.$eval('#flow3d', (e) => e.dataset.ready || null));
const r = await p.evaluate(() => {
  try { window.LAB_FLOW.start(document.getElementById('flow3d3'), 3); return 'called'; }
  catch (e) { return 'threw: ' + e.message; }
});
console.log('manual start:', r);
await p.waitForTimeout(600);
console.log('act3 ready:', await p.$eval('#flow3d3', (e) => e.dataset.ready || null), '| canvas:', await p.$eval('#flow3d3', (e) => Boolean(e.querySelector('canvas'))));
await b.close();
