import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 980, height: 860 } })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 120000 });
await p.waitForTimeout(800);
console.log(JSON.stringify(await p.evaluate(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
  const bar = document.getElementById('bar');
  return {
    bar: r(bar),
    style: { display: getComputedStyle(bar).display, height: getComputedStyle(bar).height, overflow: getComputedStyle(bar).overflow, flex: getComputedStyle(bar).flex },
    tok: r(bar.querySelector('.tok')),
    main: r(document.querySelector('main')),
    body: r(document.body),
    bodyOverflow: getComputedStyle(document.body).overflow,
  };
}), null, 1));
await b.close();
