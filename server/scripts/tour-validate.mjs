import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1200, height: 950 } })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(800);
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };

let bad = 0;
let total = 0;
const acts = await p.evaluate(() => [...document.querySelectorAll('.slide .tourchip')].map((c) => Number(c.dataset.tour)));
for (const act of acts) {
  // find the slide that carries this act's chip and open it directly
  const idx = await p.evaluate((a) => {
    const slides = [...document.querySelectorAll('.slide')];
    return slides.findIndex((s) => s.querySelector(`[data-tour="${a}"]`));
  }, act);
  await p.evaluate((i) => go(i), idx);
  await p.waitForTimeout(600);
  await p.click(`.slide.on [data-tour="${act}"]`);
  await p.waitForTimeout(900);
  const steps = [];
  for (;;) {
    const state = await p.evaluate(() => {
      const spot = document.getElementById('tourSpot').getBoundingClientRect();
      const bubble = document.getElementById('tourBubble').getBoundingClientRect();
      return {
        title: document.getElementById('tourTitle').textContent,
        count: document.getElementById('tourCount').textContent,
        w: Math.round(spot.width), h: Math.round(spot.height),
        visible: !document.getElementById('tour').hidden,
        inView: bubble.top >= 0 && bubble.left >= 0 && bubble.bottom <= innerHeight && bubble.right <= innerWidth,
      };
    });
    steps.push(state);
    const done = state.count.split('/')[0].trim() === state.count.split('/')[1].trim();
    if (done) break;
    await p.click('#tourNext');
    await p.waitForTimeout(800);
  }
  const zero = steps.filter((s) => s.w < 4 || s.h < 4);
  const off = steps.filter((s) => !s.inView);
  total += steps.length;
  bad += zero.length + off.length;
  console.log(`act ${act}: ${steps.length} steps | ${zero.length} with no spotlight | ${off.length} off screen`);
  await p.click('#tourSkip');
  await p.waitForTimeout(300);
}
console.log(`\ntotal steps ${total} | problems ${bad}`);
await b.close();
