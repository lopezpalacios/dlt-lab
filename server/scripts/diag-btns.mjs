import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1000);
console.log(JSON.stringify(await p.evaluate(() => {
  const info = (id) => { const e = document.getElementById(id); const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return { w: Math.round(r.width), bg: s.backgroundColor, color: s.color, border: s.borderColor, display: s.display, flex: s.flex }; };
  return { send: info('send'), qr: info('myqr'), ghostRule: getComputedStyle(document.getElementById('myqr')).background };
}), null, 1));
await b.close();
