import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
// mobile: rail hidden, toggle opens it
const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
await m.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await m.check('#ack'); await m.click('#start');
await m.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await m.waitForTimeout(1000);
console.log('mobile rail display:', await m.$eval('#rail', (e) => getComputedStyle(e).display));
console.log('toggle visible:', await m.$eval('#railToggle', (e) => getComputedStyle(e).display));
await m.click('#railToggle');
await m.waitForTimeout(400);
console.log('after toggle:', await m.$eval('#rail', (e) => getComputedStyle(e).display), '| rows:', await m.$$eval('.rrow', (n) => n.length));
console.log('overflow:', await m.evaluate(() => document.documentElement.scrollWidth - innerWidth));

// desktop: the tutorial step pointing at the rail
const d = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
await d.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await d.check('#ack'); await d.click('#start');
await d.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await d.waitForTimeout(900);
await d.click('[data-tour="1"]');
await d.waitForTimeout(700);
for (let i = 0; i < 5; i++) { await d.click('#tourNext'); await d.waitForTimeout(600); }
const spot = await d.evaluate(() => {
  const r = document.getElementById('tourSpot').getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), title: document.getElementById('tourTitle').textContent };
});
console.log('rail tour step:', JSON.stringify(spot));
await b.close();
