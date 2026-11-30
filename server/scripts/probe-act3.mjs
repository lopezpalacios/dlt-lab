import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 980, height: 1000 } })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1200);
const next = async () => {
  await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 });
  await p.click('#next');
  await p.waitForTimeout(350);
};
await next(); await next(); // to act 3
console.log('on:', await p.$eval('.slide.on h2', (e) => e.textContent));
await p.click('#relay');
await p.waitForFunction(() => !document.querySelector('#txBody3 .empty'), { timeout: 120000 });
console.log('act3 rows:', (await p.$$('#txBody3 tr')).length);
await p.evaluate(() => document.querySelector('.slide.on').scrollTo(0, 9999));
await p.waitForTimeout(300);
await p.screenshot({ path: 'shot-act3.png', fullPage: false });
await b.close();
