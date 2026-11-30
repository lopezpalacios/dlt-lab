import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1100, height: 900 } })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await p.waitForTimeout(600);
const read = async () => p.evaluate(() => {
  const e = document.querySelector('.slide.on .eyebrow');
  const s = getComputedStyle(e);
  const h = document.querySelector('.slide.on h2');
  return { text: e.textContent.trim().slice(0, 28), size: s.fontSize, ls: s.letterSpacing, h2: h ? getComputedStyle(h).fontSize : 'none' };
});
console.log('act1', JSON.stringify(await read()));
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
await next();
console.log('act2', JSON.stringify(await read()));
await b.close();
