import { chromium } from 'playwright-core';

const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1200, height: 950 } })).newPage();
await p.goto('https://dlt.kameloso.com/', { waitUntil: 'networkidle' });
await p.check('#ack'); await p.click('#start');
await p.waitForFunction(() => document.getElementById('bar').hidden === false, { timeout: 150000 });
await p.waitForTimeout(800);

const tours = await p.evaluate(() => window.__TOURS);
const next = async () => { await p.waitForFunction(() => !document.getElementById('next').disabled, { timeout: 60000 }); await p.click('#next'); await p.waitForTimeout(500); };

// walk every slide and read the act number from its own tutorial chip, so the
// audit survives slides being reordered
for (let n = 1; n <= 9; n++) {
  if (n > 1) await next();
  await p.waitForTimeout(500);
  const act = await p.evaluate(() => {
    const chip = document.querySelector('.slide.on .tourchip');
    return chip ? Number(chip.dataset.tour) : 0;
  });
  if (!act) continue;
  // every interactive thing on this slide, minus navigation chrome
  const interactive = await p.evaluate(() => {
    const slide = document.querySelector('.slide.on');
    const nodes = [...slide.querySelectorAll('button, input, select, [data-opt], [data-json], [data-source]')];
    const skip = new Set(['tourBtn', 'tourNext', 'tourPrev', 'tourSkip', 'back', 'next']);
    return nodes
      .filter((n) => !skip.has(n.id) && n.offsetParent !== null)
      .map((n) => (n.id ? '#' + n.id : n.dataset.opt !== undefined ? '[data-opt]' : n.dataset.json ? '[data-json]' : n.dataset.source ? '[data-source]' : n.tagName.toLowerCase() + (n.textContent ? ':' + n.textContent.trim().slice(0, 14) : '')));
  });
  const covered = (tours[act] || []).map((s) => s.sel);
  const uniq = [...new Set(interactive)];
  const missing = await p.evaluate((sels) => {
    const slide = document.querySelector('.slide.on');
    const nodes = [...slide.querySelectorAll('button, input, select, [data-opt], [data-json], [data-source]')].filter((n) => n.id !== 'tourBtn' && !n.classList.contains('tourchip'));
    // a control counts as covered when the tour targets it or any ancestor of it
    const covered = (n) => sels.some((sel) => { try { return n.closest(sel); } catch { return false; } });
    return nodes.filter((n) => !covered(n))
      .map((n) => (n.id || n.textContent.trim().slice(0, 16) || n.tagName).toString());
  }, covered);
  console.log(`slide ${n} act ${act}: ${covered.length} tutorial steps | interactive ${uniq.length} | uncovered ${missing.length}${missing.length ? ' -> ' + missing.join(', ') : ''}`);
}
await b.close();
