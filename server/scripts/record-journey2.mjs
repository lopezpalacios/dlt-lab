import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://dlt.kameloso.com';
const OUT = path.resolve('journey2');
const W = 1280;
const H = 800;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log('·', ...a);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const rec = {
  frames: [],
  n: 0,
  recording: false,
  start() { this.recording = true; },
  stop() {
    if (this.recording && this.frames.length) {
      const last = this.frames[this.frames.length - 1];
      if (!last.dur) last.dur = Date.now() - last.t;
    }
    this.recording = false;
  },
  push(buf) {
    if (!this.recording) return;
    const file = `f${String(++this.n).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(OUT, file), buf);
    this.frames.push({ file, t: Date.now() });
  },
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--hide-scrollbars'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Page.enable');
cdp.on('Page.screencastFrame', async ({ data, sessionId }) => {
  rec.push(Buffer.from(data, 'base64'));
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

const next = async () => {
  await page.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 90000 });
  await page.click('#next');
  await wait(450);
};
const settle = async (ms) => {
  // wait for any action to finish by checking the busy buttons are enabled again
  await wait(ms);
};

// ---------------------------------------------------------------- 0. start
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#ack', { timeout: 30000 });
await wait(600);
rec.start();
await wait(1500);
await page.check('#ack');
await wait(900);
rec.stop();

await page.click('#start');
await page.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 180000 });
await wait(1600);
rec.start();
await wait(2200);
rec.stop();
log('wallet ready');

// ---------------------------------------------------------------- 1. send
// start already lands on Act 01
await wait(700);
rec.start();
await wait(600);
await page.fill('#to', '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c');
await page.fill('#amt', '12.5');
await wait(500);
await page.click('#send');
rec.stop();
log('transfer sent');
await page.waitForFunction(() => !document.getElementById('send').disabled, { timeout: 180000 });
await wait(1200);
rec.start();
await wait(2600);
rec.stop();

// ---------------------------------------------------------------- 2. lend
await next();
await wait(800);
rec.start();
await wait(500);
await page.fill('#dep', '50');
await page.click('#deposit');
rec.stop();
await page.waitForFunction(() => !document.getElementById('deposit').disabled, { timeout: 180000 });
await wait(800);
rec.start();
await wait(1200);
await page.click('#borrow');
rec.stop();
await page.waitForFunction(() => !document.getElementById('borrow').disabled, { timeout: 180000 });
await wait(1200);
rec.start();
await wait(3200);
rec.stop();
log('collateral and debt');

// ---------------------------------------------------------------- 3. swap
await next();
await wait(1200);
rec.start();
await wait(500);
await page.fill('#amountIn', '5');
await wait(900);
await page.click('#swapBtn');
rec.stop();
await page.waitForFunction(() => !document.getElementById('swapBtn').disabled, { timeout: 180000 });
await wait(1500);
rec.start();
await wait(3000);
rec.stop();
log('swapped');

// ---------------------------------------------------------------- 4. audit
await next();
await wait(1000);
rec.start();
await wait(1000);
await page.evaluate(() => document.querySelector('.slide.on').scrollTo(0, 420));
await wait(2600);
rec.stop();

// ---------------------------------------------------------------- 5. mint
await next();
await wait(900);
rec.start();
await wait(600);
await page.fill('#mName', 'Alpine Reserve');
await page.fill('#mSym', 'ALPR');
await page.click('#mintToken');
rec.stop();
await page.waitForFunction(() => !document.getElementById('mintToken').disabled, { timeout: 180000 });
await wait(800);
rec.start();
await wait(1200);
await page.click('#mintPunk');
rec.stop();
await page.waitForFunction(() => !document.getElementById('mintPunk').disabled, { timeout: 180000 });
await wait(1500);
rec.start();
await wait(1600);
await page.click('[data-json]');
await wait(1800);
rec.stop();
await page.click('#modalClose');
log('token and punk minted');

// ---------------------------------------------------------------- 6. stocks
await next();
await wait(1500);
rec.start();
await wait(2200);
await page.click('#mintStocks');
rec.stop();
await page.waitForFunction(() => !document.getElementById('mintStocks').disabled, { timeout: 180000 });
await wait(1200);
rec.start();
await wait(1600);
await page.click('#etfSub');
rec.stop();
await page.waitForFunction(() => !document.getElementById('etfSub').disabled, { timeout: 180000 });
await wait(1500);
rec.start();
await wait(1800);
await page.evaluate(() => document.querySelector('.slide.on').scrollTo(0, 700));
await wait(1200);
const opt = await page.$('[data-opt="2"]');
if (opt) await opt.click();
await wait(2200);
rec.stop();
log('stocks, fund and a quiz answer');

// ---------------------------------------------------------------- 7. done
await next();
await wait(1200);
rec.start();
await wait(2600);
rec.stop();

await browser.close();
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ width: W, height: H, frames: rec.frames }));
log('frames', rec.frames.length);
