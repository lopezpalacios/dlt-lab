import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
for (const vp of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  const p = await (await b.newContext({ viewport: vp, deviceScaleFactor: 1 })).newPage();
  await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1000);
  await p.evaluate(() => go(7)); // act 6, the stocks slide
  await p.waitForTimeout(1200);
  const m = () => p.evaluate(() => {
    const s = document.querySelector('.slide.on');
    const inn = s.querySelector('.inner');
    const r = inn.getBoundingClientRect();
    const status = document.getElementById('status');
    const nav = document.querySelector('.nav').getBoundingClientRect();
    const k = /([\d.]+)/.exec(inn.style.transform || '');
    return {
      step: s.dataset.step, scale: k ? Number(k[1]) : 1,
      bottom: Math.round(r.bottom), statusTop: Math.round(status.hidden ? 0 : status.getBoundingClientRect().top),
      navTop: Math.round(nav.top), clipped: Math.round(r.bottom) > Math.round(nav.top),
    };
  });
  console.log(vp.width + 'x' + vp.height, 'before', JSON.stringify(await m()));
  await p.click('#mintStocks');
  await p.waitForTimeout(2500);
  console.log(vp.width + 'x' + vp.height, 'during', JSON.stringify(await m()));
  await p.waitForTimeout(22000);
  console.log(vp.width + 'x' + vp.height, 'after ', JSON.stringify(await m()));
  await p.close();
}
await b.close();
