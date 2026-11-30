import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await p.waitForTimeout(1200);
// simulate a server restart by dropping the session cookie
const cookies = await p.context().cookies();
await p.context().clearCookies();
console.log('cookie dropped:', cookies.length > 0);
const r = await p.evaluate(async () => {
  try {
    const s = await api('/api/vib/state');
    return { ok: true, address: s.address.slice(0, 10) };
  } catch (e) { return { ok: false, error: e.message }; }
});
console.log('after drop:', JSON.stringify(r));
await b.close();
