import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 900, height: 800 } })).newPage();
await p.goto('https://dlt.kameloso.com/anim.html', { waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
const info = await p.evaluate(() => {
  const svg = document.querySelector('#a1 svg');
  return {
    html: svg ? svg.outerHTML.slice(0, 700) : 'none',
    box: svg ? [svg.getBoundingClientRect().width, svg.getBoundingClientRect().height] : null,
    paths: svg ? svg.querySelectorAll('path').length : 0,
    fills: svg ? [...svg.querySelectorAll('path')].map((x) => x.getAttribute('fill') || getComputedStyle(x).fill).slice(0, 8) : [],
  };
});
console.log(JSON.stringify(info, null, 1).slice(0, 1400));
await b.close();
