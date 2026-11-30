import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const d = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
await d.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await d.check('#ack'); await d.click('#start');
await d.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await d.waitForTimeout(800);
console.log(await d.evaluate(() => {
  const r = document.getElementById('rail').getBoundingClientRect();
  const cs = getComputedStyle(document.getElementById('rail'));
  return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), display: cs.display, zw: cs.width };
}));
await b.close();
