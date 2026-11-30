import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 900, height: 1400 } })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 120)));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.click('#start');
await p.waitForFunction(() => document.getElementById('app').style.display !== 'none', { timeout: 120000 });
const read = () => p.evaluate(() => ({
  vib: document.getElementById('vib').textContent,
  usdl: document.getElementById('usdl').textContent,
  ltv: document.getElementById('ltv').textContent,
  clock: document.getElementById('clock').textContent,
  log: (document.getElementById('log').innerText || '').split('\n').length,
}));
await p.waitForTimeout(1500);
console.log('start', JSON.stringify(await read()));

await p.fill('#to', '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c');
await p.fill('#amt', '12.5');
await p.click('#send');
for (let i = 0; i < 10; i++) { await p.waitForTimeout(3000); const s = await read(); if (s.vib !== '100') { console.log('sent', JSON.stringify(s)); break; } }

await p.click('#deposit');
for (let i = 0; i < 10; i++) { await p.waitForTimeout(3000); const s = await read(); if (s.vib !== '87.5') { console.log('deposited', JSON.stringify(s)); break; } }

await p.click('#borrow');
for (let i = 0; i < 10; i++) { await p.waitForTimeout(3000); const s = await read(); if (s.usdl !== '100') { console.log('borrowed', JSON.stringify(s)); break; } }

await p.click('#relay');
await p.waitForTimeout(20000);
console.log('relay', JSON.stringify(await read()));
await p.screenshot({ path: 'shot-try.png', fullPage: true });
await b.close();
