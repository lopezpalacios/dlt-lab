import { chromium } from 'playwright-core';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';

const BASE = 'http://127.0.0.1:3002';
const acc = privateKeyToAccount(generatePrivateKey());
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } });

await ctx.exposeBinding('__wallet', async (_s, m) => {
  if (m.method === 'eth_requestAccounts' || m.method === 'eth_accounts') return [acc.address];
  if (m.method === 'wallet_switchEthereumChain' || m.method === 'wallet_addEthereumChain') return null;
  if (m.method === 'personal_sign') return acc.signMessage({ message: m.params[0] });
  throw new Error('x');
});
await ctx.addInitScript(() => {
  window.ethereum = { isMetaMask: true, request: (a) => window.__wallet({ method: a.method, params: a.params || [] }), on() {}, removeListener() {} };
});

const p = await ctx.newPage();
await p.goto(BASE, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1200);
await p.screenshot({ path: 'shot-connect.png' });
await p.click('#connect');
await p.waitForTimeout(1800);
await p.fill('#handle', 'jordan');
await p.click('#reg');
await p.waitForTimeout(2500);
await p.screenshot({ path: 'shot-factory.png' });

await p.click('[data-tab="exchange"]');
await p.waitForTimeout(2500);
await p.screenshot({ path: 'shot-exchange.png' });

await p.click('[data-tab="trivia"]');
await p.waitForTimeout(1500);
await p.screenshot({ path: 'shot-trivia.png' });

const s = await ctx.newPage();
await s.goto(BASE + '/screen', { waitUntil: 'domcontentloaded' });
await s.waitForTimeout(2000);
await s.screenshot({ path: 'shot-screen.png' });
await b.close();
console.log('shots done');
