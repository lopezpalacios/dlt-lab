import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 980, height: 1000 } })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1500);
console.log('links:', JSON.stringify(await p.evaluate(() => ({
  addr: document.getElementById('addr').href,
  vib: document.getElementById('vibLink').href,
  usdl: document.getElementById('usdlLink').href,
}))));

await p.fill('#to', '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c');
await p.fill('#amt', '12.5');
await p.click('#send');
await p.waitForFunction(() => !document.querySelector('#txBody .empty'), { timeout: 120000 });
console.log('act1 rows:', (await p.$$('#txBody tr')).length);

await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 120000 });
await p.click('#next');
await p.waitForTimeout(400);
await p.fill('#dep', '50');
await p.click('#deposit');
await p.waitForFunction(() => !document.querySelector('#txBody2 .empty'), { timeout: 120000 });
console.log('act2 rows:', (await p.$$('#txBody2 tr')).length);

await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 120000 });
await p.click('#next');
await p.waitForTimeout(400);
await p.click('#relay');
await p.waitForFunction(() => !document.querySelector('#txBody3 .empty'), { timeout: 120000 });
console.log('act3 rows:', (await p.$$('#txBody3 tr')).length);
await p.evaluate(() => document.querySelector('.slide.on').scrollTo(0, 9999));
await p.waitForTimeout(300);
await p.screenshot({ path: 'shot-act3.png' });
await p.click('#back');
await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('.slide.on').scrollTo(0, 9999));
await p.screenshot({ path: 'shot-act2.png' });
await b.close();
