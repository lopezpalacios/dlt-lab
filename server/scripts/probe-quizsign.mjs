import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1100, height: 1000 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 160)));
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await p.waitForTimeout(1200);
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
for (let i = 0; i < 6; i++) await next();
await p.waitForTimeout(1500);
console.log('slide:', await p.$eval('.slide.on h2', (e) => e.textContent));
console.log('key stored:', await p.evaluate(() => Boolean(localStorage.getItem('dlt_pk'))));
console.log('signer:', await p.evaluate(() => typeof window.DLTLocal?.signTx));
await p.click('[data-opt="2"]');
await p.waitForTimeout(1500);
console.log('after click:', await p.$eval('#quizSig', (e) => e.textContent));
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2000);
  const t = await p.$eval('#quizSig', (e) => e.textContent);
  if (/signed tx|not sent/.test(t)) { console.log('result:', t); break; }
}
await p.screenshot({ path: 'quiz-sign.png', clip: { x: 0, y: 80, width: 1100, height: 700 } });
await b.close();
