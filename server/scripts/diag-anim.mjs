import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 900, height: 800 } })).newPage();
p.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 160)));
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 160)));
p.on('response', async (r) => { if (r.url().includes('/anim/')) console.log('resp', r.status(), r.url().split('/').pop()); });
await p.goto('https://dlt.kameloso.com/anim.html', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
console.log('lottie type:', await p.evaluate(() => typeof window.lottie));
console.log('stage html len:', await p.evaluate(() => document.getElementById('a1').innerHTML.length));
const res = await p.evaluate(async () => {
  const j = await fetch('/anim/shard-split.json').then((r) => r.json()).catch((e) => String(e));
  return { ok: !!j.layers, layers: j.layers?.length, first: j.layers?.[0]?.nm };
});
console.log('json:', JSON.stringify(res));
await b.close();
