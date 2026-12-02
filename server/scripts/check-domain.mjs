import { chromium } from 'playwright-core';
const B = 'https://dlt-lab.academy';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })).newPage();
const fails = [];
p.on('response', (r) => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url()); });
p.on('pageerror', (e) => fails.push('js ' + e.message.slice(0, 80)));

const t0 = Date.now();
await p.goto(B + '/', { waitUntil: 'networkidle' });
console.log('load ms', Date.now() - t0, '| title', await p.title());
console.log('brand', (await p.$eval('.top', (e) => e.textContent)).replace(/\s+/g, ' ').trim().slice(0, 30));
console.log('props anims', await p.$$eval('.pstage svg', (n) => n.length));
await p.screenshot({ path: 'check-1-landing.png' });

await p.click('#next');
await p.waitForTimeout(800);
console.log('intro title', await p.$eval('.slide.on h1', (e) => e.textContent));
await p.screenshot({ path: 'check-2-intro.png' });

await p.check('#ack');
await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 120000 });
await p.waitForTimeout(2500);
console.log('after start step', await p.evaluate(() => document.querySelector('.slide.on').dataset.step), '|', await p.$eval('.slide.on .eyebrow', (e) => e.textContent.trim().slice(0, 26)));
console.log('blocks', await p.$$eval('.bblock', (n) => n.length), '| valid', await p.$$eval('.bbadge', (n) => n.map((x) => x.textContent).join(',')));
await p.click('#chainTamper');
await p.waitForTimeout(400);
console.log('after tamper', await p.$$eval('.bbadge', (n) => n.map((x) => x.textContent).join(',')));
await p.click('#chainMine');
await p.waitForTimeout(1200);
await p.screenshot({ path: 'check-3-block-act.png' });
console.log('repaired', await p.$$eval('.bbadge', (n) => n.map((x) => x.textContent).join(',')));
console.log('failures', fails.length ? JSON.stringify(fails.slice(0, 4)) : 'none');
await b.close();
