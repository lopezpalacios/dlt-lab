import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext()).newPage();
await p.goto('https://dlt.kameloso.com/anim.html', { waitUntil: 'networkidle' });
const out = await p.evaluate(() => {
  const data = {
    v: '5.7.4', fr: 30, ip: 0, op: 60, w: 200, h: 100, assets: [],
    layers: [{
      ddd: 0, ind: 1, ty: 4, nm: 'r', sr: 1,
      ks: { o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 0, k: [100, 50] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] } },
      ao: 0,
      shapes: [{ ty: 'gr', it: [
        { ty: 'rc', d: 1, s: { a: 0, k: [80, 40] }, p: { a: 0, k: [0, 0] }, r: { a: 0, k: 2 } },
        { ty: 'fl', c: { a: 0, k: [0.36, 0.17, 0.53, 1] }, o: { a: 0, k: 100 }, r: 1 },
        { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
      ] }],
      ip: 0, op: 60, st: 0, bm: 0,
    }],
  };
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#fff';
  document.body.appendChild(host);
  const a = lottie.loadAnimation({ container: host, renderer: 'svg', loop: true, autoplay: true, animationData: data });
  return new Promise((res) => setTimeout(() => {
    const svg = host.querySelector('svg');
    const path = host.querySelector('path');
    res({ hasSvg: !!svg, d: path ? path.getAttribute('d') : null, transform: host.querySelector('g > g')?.getAttribute('transform'), html: svg ? svg.outerHTML.slice(0, 300) : null });
  }, 700));
});
console.log(JSON.stringify(out, null, 1));
await b.close();
