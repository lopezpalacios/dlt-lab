import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://dlt.kameloso.com';
const ADMIN = process.env.ADMIN_TOKEN;
const OUT = path.resolve('journey');
const W = 1280;
const H = 800;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const seat = JSON.parse(fs.readFileSync('paper/seat-019.txt', 'utf8'));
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

const admin = (phase) =>
  fetch(`${BASE}/api/admin/phase`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-admin-token': ADMIN },
    body: JSON.stringify({ phase }),
  });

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

// ---------------------------------------------------------------- 1. scan
await page.goto(seat.url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#handle', { timeout: 30000 });
await wait(600);
rec.start();
await wait(1200);
await page.type('#handle', 'jordan', { delay: 90 });
await wait(500);
rec.stop();

// --------------------------------------------------------------- 2. faucet
await page.click('#reg');
await page.waitForSelector('#claim', { timeout: 15000 });
await wait(900);
rec.start();
await wait(900);
await page.click('#claim');
await page.waitForSelector('.nyan', { timeout: 8000 });
await wait(3500);
rec.stop();
log('claim started, waiting for funds');

for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.funded) break;
  await wait(1500);
}
await wait(1200);

// -------------------------------------------------------------- 3. factory
rec.start();
await wait(700);
await page.click('[data-tab="factory"]');
await page.waitForSelector('#tName', { timeout: 10000 });
await wait(600);
await page.type('#tName', 'Alpine Coin', { delay: 55 });
await page.type('#tSym', 'ALP', { delay: 90 });
await wait(500);
await page.click('#mkToken');
rec.stop();
log('token deploy sent');

for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.token) break;
  await wait(1500);
}
rec.start();
await wait(1400);
await page.click('#mkPunk');
rec.stop();
log('punk mint sent');

for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.punk) break;
  await wait(1500);
}
await wait(1200);
rec.start();
await wait(3200);
await page.screenshot({ path: 'shot-journey-punk.png' });
rec.stop();

// --------------------------------------------------------------- 4. trivia
await admin('TRIVIA');
await wait(1200);
rec.start();
await page.click('[data-tab="trivia"]');
await page.waitForSelector('[data-choice="0"]', { timeout: 15000 });
await wait(1400);
await page.click('[data-choice="0"]');
await wait(2200);
rec.stop();

// ------------------------------------------------------------- 5. exchange
await admin('EXCHANGE');
await wait(1000);
rec.start();
await page.click('[data-tab="exchange"]');
await page.waitForSelector('#swap', { timeout: 15000 });
await wait(1800);
await page.click('#swap');
await wait(1500);
rec.stop();
log('swap sent');

for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.trades > 0) break;
  await wait(1500);
}
await wait(1500);
rec.start();
await wait(2500);
await page.mouse.wheel(0, 700);
await wait(2500);
rec.stop();

await browser.close();
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ width: W, height: H, frames: rec.frames }));
log('frames', rec.frames.length);
