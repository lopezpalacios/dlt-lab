import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 140)));
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
const nx = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(600); };
await nx(); await nx();
await p.waitForTimeout(1500);
const read = async () => p.evaluate(() => ({
  vib: document.getElementById('vib').textContent,
  usdl: document.getElementById('usdl').textContent,
  status: document.getElementById('status')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 60),
}));
await p.fill('#amountIn', '95');
await p.waitForTimeout(900);
await p.click('#swapBtn');
console.log('after click  ', JSON.stringify(await read()));
for (let i = 0; i < 8; i++) {
  await p.waitForTimeout(6000);
  console.log('t+' + ((i + 1) * 6) + 's', JSON.stringify(await read()));
}
await b.close();
