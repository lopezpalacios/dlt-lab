import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 120)));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1200);
await p.click('#next');
await p.waitForTimeout(400);
const idle = await p.evaluate(() => ({ risk: document.getElementById('riskline').textContent, marker: document.getElementById('gMarker').style.left }));
console.log('idle:', JSON.stringify(idle));

await p.fill('#dep', '50');
await p.click('#deposit');
await p.waitForFunction(() => !document.getElementById('deposit').disabled, { timeout: 120000 });
await p.waitForTimeout(600);
console.log('after deposit:', JSON.stringify(await p.evaluate(() => ({
  coll: document.getElementById('pColl').textContent,
  val: document.getElementById('pVal').textContent,
  max: document.getElementById('pMax').textContent,
  marker: document.getElementById('gMarker').style.left,
  risk: document.getElementById('riskline').textContent,
}))));

await p.click('#borrow');
await p.waitForFunction(() => !document.getElementById('borrow').disabled, { timeout: 120000 });
await p.waitForTimeout(600);
console.log('after borrow:', JSON.stringify(await p.evaluate(() => ({
  debt: document.getElementById('pDebt').textContent,
  marker: document.getElementById('gMarker').style.left,
  label: document.getElementById('gLabel').textContent,
  risk: document.getElementById('riskline').textContent,
}))));
await p.screenshot({ path: 'shot-collateral.png', clip: { x: 0, y: 150, width: 1000, height: 620 } });

await p.fill('#wd', '10');
await p.click('#withdraw');
await p.waitForFunction(() => !document.getElementById('withdraw').disabled, { timeout: 120000 });
await p.waitForTimeout(800);
console.log('after withdraw:', JSON.stringify(await p.evaluate(() => ({
  coll: document.getElementById('pColl').textContent,
  marker: document.getElementById('gMarker').style.left,
  rows: document.querySelectorAll('#txBody2 tr').length,
}))));
await b.close();
