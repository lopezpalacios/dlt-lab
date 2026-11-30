import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const d = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
await d.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await d.check('#ack'); await d.click('#start');
await d.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await d.waitForTimeout(1500);
await d.click('[data-tour="1"]');
await d.waitForTimeout(900);
for (let i = 0; i < 5; i++) { await d.click('#tourNext'); await d.waitForTimeout(900); }
console.log(await d.evaluate(() => ({
  sel: window.__TOURS?.[1]?.[window.__tourIdx ?? -1]?.sel || 'n/a',
  title: document.getElementById('tourTitle').textContent,
  hasRail: Boolean(document.querySelector('#rail')),
  spotW: document.getElementById('tourSpot').style.width,
})));
// step once more to see the title change
await d.click('#tourNext');
await d.waitForTimeout(800);
console.log('next:', await d.evaluate(() => document.getElementById('tourTitle').textContent));
await b.close();
