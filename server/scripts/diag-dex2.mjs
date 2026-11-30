import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
p.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 160)));
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1500);
const r = await p.evaluate(async () => {
  try {
    const d = await fetch('/api/dex/state', { credentials: 'same-origin' }).then((x) => x.json());
    return { keys: Object.keys(d), pools: (d.pools || []).length, err: d.error || null };
  } catch (e) { return { err: String(e) }; }
});
console.log('direct fetch:', JSON.stringify(r));
const r2 = await p.evaluate(async () => { try { await loadDex(); return { pools: (dex?.pools || []).length, rows: document.querySelectorAll('#poolBody tr').length }; } catch (e) { return { err: String(e) }; } });
console.log('loadDex:', JSON.stringify(r2));
await b.close();
