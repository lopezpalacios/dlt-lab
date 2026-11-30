import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1100, height: 950 } })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await p.waitForTimeout(800);
for (let act = 1; act <= 7; act++) {
  await p.evaluate((n) => go(n), act);
  await p.waitForTimeout(700);
  const i = await p.evaluate(() => {
    const s = document.querySelector('.slide.on');
    const label = s.querySelector('.eyebrow');
    const stage = s.querySelector('.flowstage');
    const wrap = stage ? stage.closest('.flowwrap') : null;
    return {
      step: Number(s.dataset.step),
      size: getComputedStyle(label).fontSize,
      title: label.classList.contains('title'),
      h2: Boolean(s.querySelector('h2')),
      scene: Boolean(stage),
      sceneFirst: wrap ? [...s.querySelector('.inner').children].indexOf(wrap) === 1 : null,
    };
  });
  console.log('act', act, JSON.stringify(i));
}
await b.close();
