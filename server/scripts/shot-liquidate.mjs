import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1200, height: 950 }, deviceScaleFactor: 2 })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(700);
await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 });
await p.click('#next'); await p.waitForTimeout(700);
await p.click('[data-tour="2"]');
await p.waitForTimeout(900);
for (let i = 0; i < 8; i++) { await p.click('#tourNext'); await p.waitForTimeout(700); }
console.log('step:', await p.$eval('#tourCount', (e) => e.textContent), '|', await p.$eval('#tourTitle', (e) => e.textContent));
await p.screenshot({ path: 'tour-liquidate.png' });
await p.click('#tourNext');
await p.waitForTimeout(800);
await p.screenshot({ path: 'tour-liquidate2.png' });
await b.close();
