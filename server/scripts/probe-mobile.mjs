import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });

// desktop: the tables come back
const d = await (await b.newContext({ viewport: { width: 1280, height: 950 }, deviceScaleFactor: 2 })).newPage();
d.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 120)));
await d.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await d.check('#ack'); await d.click('#start');
await d.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await d.waitForTimeout(1000);
await d.fill('#to', '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c');
await d.fill('#amt', '3');
await d.click('#send');
await d.waitForTimeout(18000);
console.log('txBody rows:', await d.$$eval('#txBody tr', (n) => n.length), '| first:', (await d.$eval('#txBody tr', (e) => e.textContent)).replace(/\s+/g, ' ').slice(0, 60));
console.log('rail gone:', await d.$eval('#rail', () => true).catch(() => false) === false);
await d.screenshot({ path: 'tables-desktop.png', clip: { x: 0, y: 60, width: 1280, height: 700 } });

// mobile: no horizontal overflow, tables scroll inside their frame
const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })).newPage();
await m.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await m.check('#ack'); await m.click('#start');
await m.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await m.waitForTimeout(1200);
console.log('mobile overflow:', await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
console.log('table scrollable:', await m.$eval('.tablescroll', (e) => e.scrollWidth > e.clientWidth).catch(() => 'no table on slide'));
await m.screenshot({ path: 'mobile-act1.png' });
const next = async () => { await m.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await m.click('#next'); await m.waitForTimeout(600); };
for (let i = 0; i < 4; i++) await next();
await m.waitForTimeout(1200);
console.log('mobile act5 overflow:', await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
await m.screenshot({ path: 'mobile-act5.png' });
await b.close();
