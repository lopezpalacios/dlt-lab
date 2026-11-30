import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1100, height: 860 }, deviceScaleFactor: 2 })).newPage();
await p.goto('https://dlt.kameloso.com/try', { waitUntil: 'networkidle' });
await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(1000);
await p.evaluate(() => localStorage.setItem('dlt_code_theme', 'dark'));
await p.reload({ waitUntil: 'networkidle' });
await p.waitForTimeout(1200);
// after reload the wallet persists via cookie; open the drawer
await p.click('#auditTab').catch(() => {});
await p.waitForTimeout(900);
console.log('dark class:', await p.$eval('#drawer', (e) => e.classList.contains('dark')));
console.log('head bg:', await p.$eval('.drawer-head', (e) => getComputedStyle(e).backgroundColor));
console.log('body bg:', await p.$eval('.drawer-body', (e) => getComputedStyle(e).backgroundColor));
await p.screenshot({ path: 'shot-code-dark2.png', clip: { x: 460, y: 0, width: 640, height: 520 } });
await b.close();
