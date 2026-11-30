import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const d = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
await d.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await d.check('#ack'); await d.click('#start');
await d.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await d.waitForTimeout(900);
await d.click('[data-tour="1"]');
await d.waitForTimeout(700);
for (let i = 0; i < 5; i++) { await d.click('#tourNext'); await d.waitForTimeout(700); }
console.log(await d.evaluate(() => {
  const s = document.getElementById('tourSpot');
  const r = document.getElementById('rail').getBoundingClientRect();
  return {
    title: document.getElementById('tourTitle').textContent,
    spot: [s.style.left, s.style.top, s.style.width, s.style.height],
    rail: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
    spotRect: (() => { const q = s.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)]; })(),
  };
}));
await b.close();
