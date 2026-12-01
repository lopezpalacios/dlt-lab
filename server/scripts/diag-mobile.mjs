import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
await m.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await m.check('#ack'); await m.click('#start');
await m.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await m.waitForTimeout(800);
console.log(await m.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.height)]; };
  const cs = (s, p) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[p] : null; };
  return {
    top: r('.top'), bar: r('.bar'), inner: r('.slide.on .inner'), h1: r('.slide.on .eyebrow'),
    barPad: cs('.bar', 'padding'), innerPad: cs('.slide.on .inner', 'paddingTop'),
    barFont: cs('.bar .sv, .bar .v', 'fontSize'),
  };
}));
await b.close();
