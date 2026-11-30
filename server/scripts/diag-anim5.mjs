import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext()).newPage();
await p.goto('https://dlt.kameloso.com/anim.html', { waitUntil: 'networkidle' });
const out = await p.evaluate(() => {
  const mk = (kf) => ({
    v: '5.7.4', fr: 30, ip: 0, op: 60, w: 200, h: 100, assets: [],
    layers: [{
      ddd: 0, ind: 1, ty: 4, nm: 'r', sr: 1,
      ks: { o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 0, k: [100, 50] }, a: { a: 0, k: [0, 0] }, s: kf },
      ao: 0,
      shapes: [{ ty: 'gr', it: [
        { ty: 'rc', d: 1, s: { a: 0, k: [80, 40] }, p: { a: 0, k: [0, 0] }, r: { a: 0, k: 2 } },
        { ty: 'fl', c: { a: 0, k: [0.36, 0.17, 0.53, 1] }, o: { a: 0, k: 100 }, r: 1 },
        { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
      ] }],
      ip: 0, op: 60, st: 0, bm: 0,
    }],
  });
  const variants = {
    plain: { a: 1, k: [{ t: 0, s: [0, 0] }, { t: 30, s: [100, 100] }] },
    eased: { a: 1, k: [{ t: 0, s: [0, 0], i: { x: 0.5, y: 1 }, o: { x: 0.5, y: 0 } }, { t: 30, s: [100, 100] }] },
    three: { a: 1, k: [{ t: 0, s: [0, 0, 0] }, { t: 30, s: [100, 100, 100] }] },
  };
  const res = {};
  for (const [name, kf] of Object.entries(variants)) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden';
    document.body.appendChild(host);
    lottie.loadAnimation({ container: host, renderer: 'svg', loop: true, autoplay: true, animationData: mk(kf) });
    const g = host.querySelector('g > g');
    res[name] = g ? g.getAttribute('transform') : 'none';
    host.remove();
  }
  return res;
});
console.log(JSON.stringify(out, null, 1));
await b.close();
