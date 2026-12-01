import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
await m.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await m.check('#ack'); await m.click('#start');
await m.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await m.waitForTimeout(600);
console.log(await m.evaluate(() => [...document.body.children].map((e) => {
  const r = e.getBoundingClientRect();
  return `${e.tagName}.${(e.className || '').toString().slice(0, 18)} top=${Math.round(r.top)} h=${Math.round(r.height)} mt=${getComputedStyle(e).marginTop}`;
})));
await b.close();
