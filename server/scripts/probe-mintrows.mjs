import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 150)));
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
for (let i = 0; i < 5; i++) await next();
await p.waitForTimeout(1500);
console.log('rows:', await p.$$eval('#stockBody tr', (n) => n.map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 46))));
// mint 3 PVIDIA only
await p.fill('.mintamt[data-sym="PVIDIA"]', '3');
await p.click('.mintrow[data-sym="PVIDIA"]');
await p.waitForFunction(() => !document.getElementById('mintStocks').disabled, { timeout: 180000 });
await p.waitForTimeout(1800);
console.log('after single:', await p.$$eval('#stockBody tr', (n) => n.map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 34))));
// mint 7 of each
await p.fill('#mintAmt', '7');
await p.click('#mintStocks');
await p.waitForFunction(() => !document.getElementById('mintStocks').disabled, { timeout: 180000 });
await p.waitForTimeout(1800);
console.log('after bulk:', await p.$$eval('#stockBody tr', (n) => n.map((x) => x.textContent.replace(/\s+/g, ' ').trim().slice(0, 30))));
// deposit 2 of each
await p.fill('#depAmt', '2');
await p.click('#etfSub');
await p.waitForFunction(() => !document.getElementById('etfSub').disabled, { timeout: 240000 });
await p.waitForTimeout(1500);
console.log('etf:', await p.$eval('#etfShares', (e) => e.textContent), 'shares | nav', await p.$eval('#etfNav', (e) => e.textContent));
await p.screenshot({ path: 'mintrows.png', clip: { x: 120, y: 80, width: 1300, height: 900 } });
await b.close();
