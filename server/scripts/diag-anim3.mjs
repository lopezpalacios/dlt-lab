import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 900, height: 900 } })).newPage();
await p.goto('https://dlt.kameloso.com/anim.html', { waitUntil: 'networkidle' });
await p.waitForTimeout(1000);
const out = await p.evaluate(() => {
  const res = {};
  for (const id of ['a1', 'a4']) {
    const svg = document.querySelector(`#${id} svg`);
    const gs = svg ? [...svg.querySelectorAll('g > g')].slice(0, 4) : [];
    res[id] = {
      transforms: gs.map((g) => g.getAttribute('transform')),
      paths: svg ? [...svg.querySelectorAll('path')].slice(0, 3).map((x) => (x.getAttribute('d') || '').slice(0, 40)) : [],
      display: gs.map((g) => g.getAttribute('style')),
    };
  }
  return res;
});
console.log(JSON.stringify(out, null, 1).slice(0, 1200));
await b.close();
