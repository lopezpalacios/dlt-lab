import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1100, height: 860 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 140)));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(800);
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
await next(); // act 2
await p.waitForTimeout(600);
console.log('chips:', await p.$$eval('.tourchip', (n) => n.length));
await p.click('[data-tour="2"]');
await p.waitForTimeout(900);
console.log('act2 tour:', await p.$eval('#tourTitle', (e) => e.textContent), '|', await p.$eval('#tourCount', (e) => e.textContent));
await p.screenshot({ path: 'tour-act2.png' });
await p.click('#tourNext');
await p.waitForTimeout(900);
console.log('act2 step2:', await p.$eval('#tourTitle', (e) => e.textContent));
await p.click('#tourSkip');
await p.waitForTimeout(300);
console.log('closed:', await p.$eval('#tour', (e) => e.hidden));
await next(); // act 3
await p.waitForTimeout(600);
await p.click('[data-tour="3"]');
await p.waitForTimeout(900);
console.log('act3 tour:', await p.$eval('#tourTitle', (e) => e.textContent), '|', await p.$eval('#tourCount', (e) => e.textContent));
await b.close();
