import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1100, height: 950 } })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden !== false || document.getElementById('bar').hidden === false, { timeout: 180000 });
await p.waitForTimeout(1500);
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };
// start lands on Act 01; walk 1..7 explicitly
for (let act = 1; act <= 7; act++) {
  if (act > 1) await next();
  await p.waitForTimeout(400);
  const step = await p.evaluate(() => Number(document.querySelector('.slide.on').dataset.step));
  if (step !== act) { console.log('drift: wanted', act, 'got', step); }
  const info = await p.evaluate(() => {
    const s = document.querySelector('.slide.on');
    const label = s.querySelector('.eyebrow');
    const h2 = s.querySelector('h2');
    const stage = s.querySelector('.flowstage');
    const inner = s.querySelector('.inner');
    let order = 'no scene';
    if (stage) {
      const kids = [...inner.children];
      order = 'scene at child ' + kids.indexOf(stage.closest('.flowwrap')) + ' of ' + kids.length;
    }
    return {
      labelSize: label ? getComputedStyle(label).fontSize : 'none',
      titleClass: label ? label.classList.contains('title') : false,
      h2: h2 ? h2.textContent.slice(0, 24) : null,
      order,
    };
  });
  console.log('act', act, 'step', step, JSON.stringify(info));
}
await b.close();
