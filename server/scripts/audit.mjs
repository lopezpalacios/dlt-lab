import { chromium } from 'playwright-core';
const BASE = 'https://dlt.kameloso.com';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } });
const p = await ctx.newPage();
const fails = [];
const errors = [];
p.on('requestfailed', (r) => fails.push(r.url()));
p.on('response', (r) => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url()); });
p.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));

await p.goto(BASE + '/', { waitUntil: 'networkidle' });
console.log('root title:', await p.title());
console.log('has deck:', await p.$eval('#tourBtn', () => true).catch(() => false));
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(700); };
const seen = [];
for (let i = 0; i < 8; i++) {
  seen.push(await p.evaluate(() => (document.querySelector('.slide.on h2') || {}).textContent || 'done'));
  const atEnd = await p.$eval('#next', (e) => e.disabled);
  if (atEnd) break;
  await next();
}
console.log('slides:', seen.length, '| first/last:', seen[0], '/', seen[seen.length - 1]);
console.log('failed requests:', fails.length ? JSON.stringify(fails.slice(0, 6)) : 'none');
console.log('page errors:', errors.length ? JSON.stringify(errors.slice(0, 4)) : 'none');

// classic page still sane
const p2 = await ctx.newPage();
const f2 = [];
p2.on('response', (r) => { if (r.status() >= 400) f2.push(r.status() + ' ' + r.url()); });
await p2.goto(BASE + '/classic', { waitUntil: 'networkidle' });
await p2.waitForTimeout(1200);
console.log('classic failures:', f2.length ? JSON.stringify(f2.slice(0, 4)) : 'none');

// mobile smoke on the deck
const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
const p3 = await m.newPage();
const f3 = [];
p3.on('response', (r) => { if (r.status() >= 400) f3.push(r.status() + ' ' + r.url()); });
await p3.goto(BASE + '/', { waitUntil: 'networkidle' });
await p3.waitForTimeout(800);
const overflow = await p3.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
console.log('mobile overflow:', overflow, '| failures:', f3.length ? JSON.stringify(f3.slice(0, 4)) : 'none');
await b.close();
