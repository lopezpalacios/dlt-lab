import { chromium } from 'playwright-core';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
const BASE='https://dlt.kameloso.com';
const acc=privateKeyToAccount(generatePrivateKey());
const b=await chromium.launch({channel:'chrome',headless:true});
const ctx=await b.newContext({viewport:{width:1100,height:1000}});
await ctx.exposeBinding('__wallet', async (_s,m)=>{
  if(m.method==='eth_requestAccounts'||m.method==='eth_accounts') return [acc.address];
  if(m.method==='wallet_switchEthereumChain'||m.method==='wallet_addEthereumChain') return null;
  if(m.method==='personal_sign') return acc.signMessage({message:m.params[0]});
  throw new Error('x');
});
await ctx.addInitScript(()=>{window.ethereum={isMetaMask:true,request:(a)=>window.__wallet({method:a.method,params:a.params||[]}),on(){},removeListener(){}}});
const p=await ctx.newPage();
await p.goto(BASE,{waitUntil:'domcontentloaded'});
await p.waitForTimeout(1200);
await p.click('#connect'); await p.waitForTimeout(2000);
await p.fill('#handle','txprobe'); await p.click('#reg'); await p.waitForTimeout(3000);
// wait for the lab wallet to be funded
for(let i=0;i<40;i++){
  const s=await p.evaluate(()=>fetch('/api/state').then(r=>r.json()));
  if(s.me && BigInt(s.me.lab)>0n) break;
  await p.waitForTimeout(1000);
}
await p.click('[data-tab="exchange"]'); await p.waitForTimeout(2000);
await p.click("#swap");
for (let i = 0; i < 30; i++) {
  const s = await p.evaluate(() => fetch('/api/state').then((r) => r.json()));
  if (s.me?.txs?.length) { await p.waitForTimeout(4000); break; }
  await p.waitForTimeout(2000);
}
await p.screenshot({path:'shot-tx.png', fullPage:true});
const st=await p.evaluate(()=>fetch('/api/state').then(r=>r.json()));
console.log('txs:', JSON.stringify(st.me.txs?.slice(0,3)));
await b.close();
