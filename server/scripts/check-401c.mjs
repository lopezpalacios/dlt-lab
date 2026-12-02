import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await p.goto('https://dlt-lab.academy/', { waitUntil: 'networkidle' });
await p.click('#next'); await p.waitForTimeout(400);
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 120000 });
const res = await p.evaluate(async () => {
  const out = [];
  for (let i = 0; i < 6; i++) {
    const r = await fetch('/api/vib/state', { credentials: 'same-origin' });
    out.push(r.status);
    await new Promise((x) => setTimeout(x, 400));
  }
  return { statuses: out, cookie: document.cookie };
});
console.log(JSON.stringify(res));
await b.close();
