import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 900, height: 1200 } })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.click('#start');
await p.waitForFunction(() => document.getElementById('app').style.display !== 'none', { timeout: 60000 });
await p.waitForTimeout(2500);
const bal = await p.evaluate(() => ({ vib: document.getElementById('vib').textContent, usdl: document.getElementById('usdl').textContent, price: document.getElementById('price').textContent }));
console.log('wallet:', JSON.stringify(bal));

await p.fill('#to', '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c');
await p.fill('#amt', '12.5');
await p.click('#send');
await p.waitForTimeout(25000);
console.log('after send vib:', await p.$eval('#vib', (e) => e.textContent));

await p.fill('#dep', '50');
await p.click('#deposit');
await p.waitForTimeout(25000);
await p.click('#borrow');
await p.waitForTimeout(25000);
await p.waitForTimeout(3000);
console.log('after borrow:', JSON.stringify(await p.evaluate(() => ({ vib: document.getElementById('vib').textContent, usdl: document.getElementById('usdl').textContent, ltv: document.getElementById('ltv').textContent }))));
console.log('errors:', errs.slice(0, 2));
await p.screenshot({ path: 'shot-try.png', fullPage: true });
await b.close();
