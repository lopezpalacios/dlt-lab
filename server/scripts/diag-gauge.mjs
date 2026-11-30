import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(800);
await p.click('#next');
await p.waitForTimeout(400);
console.log(JSON.stringify(await p.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return { w: Math.round(b.width), h: Math.round(b.height), bg: s.backgroundColor, display: s.display }; };
  const track = document.querySelector('.track');
  return {
    track: r(track),
    safe: r(document.querySelector('.ltv-seg.safe')),
    warn: r(document.querySelector('.ltv-seg.warn')),
    danger: r(document.querySelector('.ltv-seg.danger')),
    marker: r(document.querySelector('.ltv-marker')),
  };
}), null, 1));
await b.close();
