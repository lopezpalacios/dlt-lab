import { chromium } from 'playwright-core';

// sender session over HTTP
const BASE = 'https://dlt.kameloso.com';
let cookie = '';
const call = async (path, method = 'GET', body) => {
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const sender = await call('/api/try/start', 'POST', {});
console.log('sender ready', sender.body.address.slice(0, 8));

// recipient in a browser
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 120)));
await p.goto(BASE + '/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1500);
const addr = await p.$eval('#addr', (e) => e.textContent);
console.log('recipient bar:', addr, '| vib', await p.$eval('#vib', (e) => e.textContent));

// full address from the server state (the bar is short)
const full = await p.evaluate(() => fetch('/api/vib/state').then((r) => r.json()).then((s) => s.address));
console.log('full', full);
// give the sender's gas a moment to land, then send
let send;
for (let i = 0; i < 6; i++) {
  await new Promise((r) => setTimeout(r, 2500));
  send = await call('/api/vib/transfer', 'POST', { to: full, amount: '7' });
  if (send.status === 200) break;
}
console.log('sent', send.status, send.body.error || 'ok');

for (let i = 0; i < 8; i++) {
  await p.waitForTimeout(2000);
  const vib = await p.$eval('#vib', (e) => e.textContent);
  const toasts = await p.$$eval('.toast', (n) => n.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  if (toasts.length) {
    console.log('toast after', (i + 1) * 2, 's:', JSON.stringify(toasts[0]));
    console.log('bar now:', vib);
    await p.screenshot({ path: 'toast.png', clip: { x: 600, y: 600, width: 400, height: 300 } });
    break;
  }
  if (i === 7) console.log('no toast; bar', vib);
}
await b.close();
