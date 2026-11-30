import { chromium } from 'playwright-core';
const b = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const ctx = await b.newContext({ viewport: { width: 900, height: 1200 }, permissions: ['camera'] });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 120)));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('app').style.display !== 'none', { timeout: 120000 });
await p.waitForTimeout(2000);

await p.click('#myqr');
await p.waitForTimeout(600);
const qrSvg = await p.$('#modalBody .qrbox svg');
console.log('my qr rendered:', Boolean(qrSvg));
await p.screenshot({ path: 'shot-qr.png', clip: { x: 0, y: 0, width: 900, height: 900 } });

// prove the decoder reads what the generator writes
const decoded = await p.evaluate(() => {
  const addr = lastState.address;
  const q = qrcode(0, 'M'); q.addData(addr); q.make();
  const n = q.getModuleCount();
  const cell = 6, pad = 24;
  const c = document.createElement('canvas');
  c.width = c.height = n * cell + pad * 2;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect(pad + col * cell, pad + r * cell, cell, cell);
  const img = g.getImageData(0, 0, c.width, c.height);
  const res = jsQR(img.data, img.width, img.height);
  return { expected: addr, got: res ? res.data : null };
});
console.log('decode round trip:', JSON.stringify(decoded));

await p.click('#modalClose');
await p.click('#scan');
await p.waitForTimeout(2500);
console.log('camera video present:', Boolean(await p.$('#cam')));
await p.screenshot({ path: 'shot-scan.png', clip: { x: 0, y: 0, width: 900, height: 900 } });
await p.click('#modalClose');
await b.close();
