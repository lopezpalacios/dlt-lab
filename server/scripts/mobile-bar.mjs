import { chromium, devices } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1500);
const m = await p.evaluate(() => {
  const bar = document.getElementById('bar');
  const items = [...bar.children].map((c) => ({ t: (c.textContent || '').trim().slice(0, 12), x: Math.round(c.getBoundingClientRect().x), y: Math.round(c.getBoundingClientRect().y), w: Math.round(c.getBoundingClientRect().width) }));
  const cs = getComputedStyle(bar);
  return { h: Math.round(bar.getBoundingClientRect().height), sh: bar.scrollHeight, flex: cs.flex, wrap: cs.flexWrap, items: items.map((i) => i.t + '@' + i.y) };
});
console.log(JSON.stringify(m, null, 1));
await p.screenshot({ path: 'm-bar.png', clip: { x: 0, y: 0, width: 390, height: 300 } });
await b.close();
