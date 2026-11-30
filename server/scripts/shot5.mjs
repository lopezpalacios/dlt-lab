import { chromium } from 'playwright-core';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
const acc = privateKeyToAccount(generatePrivateKey());
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 1100, height: 700 } });
await ctx.exposeBinding('__wallet', async (_s, m) => {
  if (m.method === 'eth_accounts' || m.method === 'eth_requestAccounts') return [acc.address];
  if (m.method === 'wallet_switchEthereumChain' || m.method === 'wallet_addEthereumChain') return null;
  if (m.method === 'personal_sign') return acc.signMessage({ message: m.params[0] });
  throw new Error('x');
});
await ctx.addInitScript(() => { window.ethereum = { isMetaMask: true, request: (a) => window.__wallet({ method: a.method, params: a.params || [] }), on() {}, removeListener() {} }; });
const p = await ctx.newPage();
await p.goto('https://dlt.kameloso.com', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1800);
await p.screenshot({ path: 'shot-auth.png' });
await b.close(); console.log('ok');
