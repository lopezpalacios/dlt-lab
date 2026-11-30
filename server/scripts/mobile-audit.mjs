import { chromium, devices } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ ...devices['iPhone 13'] });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 120)));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.waitForTimeout(600);
await p.screenshot({ path: 'm-0.png', fullPage: false });
const metrics = await p.evaluate(() => ({
  vw: window.innerWidth, scrollW: document.documentElement.scrollWidth,
  barH: document.getElementById('bar').getBoundingClientRect().height,
  navH: document.querySelector('.nav').getBoundingClientRect().height,
}));
console.log('metrics', JSON.stringify(metrics));
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1200);
console.log('overflow after start:', await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
await p.screenshot({ path: 'm-1.png' });
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
for (const n of [2, 3, 4]) {
  await next();
  await p.waitForTimeout(900);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const tables = await p.evaluate(() => [...document.querySelectorAll('.slide.on table')].map((t) => ({ w: Math.round(t.getBoundingClientRect().width), sw: t.scrollWidth })));
  console.log('slide', n, 'overflow', ov, 'tables', JSON.stringify(tables));
  await p.screenshot({ path: `m-${n}.png` });
}
await b.close();
