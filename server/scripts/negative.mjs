import fs from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
const BASE = 'https://dlt.kameloso.com';
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  FAIL', m); } else console.log('  ok  ', m); };

// 1. no session
const anon = await fetch(BASE + '/api/faucet', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
ok(anon.status === 401, `faucet without session -> ${anon.status}`);

// 2. bad address
const w = await fetch(BASE + '/api/wallet?address=nope');
ok(w.status === 400, `wallet with bad address -> ${w.status}`);

// 3. duplicate claim
const seat = JSON.parse(fs.readFileSync('paper/load3-01.txt', 'utf8'));
const acc = privateKeyToAccount(seat.privateKey);
let cookie = '';
const post = async (p, b) => {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(b || {}) });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const ch = await post('/api/auth/challenge', { address: acc.address });
const sig = await acc.signMessage({ message: ch.body.message });
await post('/api/auth/verify', { address: acc.address, signature: sig });
const again = await post('/api/faucet', {});
ok(again.status === 400 && /already claimed/.test(again.body.error || ''), `second claim -> ${again.status} ${again.body.error || ''}`);

// 4. duplicate handle
const other = JSON.parse(fs.readFileSync('paper/load3-02.txt', 'utf8'));
const acc2 = privateKeyToAccount(other.privateKey);
let cookie2 = '';
const post2 = async (p, b) => {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie2 ? { cookie: cookie2 } : {}) }, body: JSON.stringify(b || {}) });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie2 = set.map((c) => c.split(';')[0]).join('; ');
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const ch2 = await post2('/api/auth/challenge', { address: acc2.address });
const sig2 = await acc2.signMessage({ message: ch2.body.message });
await post2('/api/auth/verify', { address: acc2.address, signature: sig2 });
const dup = await post2('/api/register', { handle: 'n01' });
ok(dup.status === 400 && /taken/.test(dup.body.error || ''), `duplicate handle -> ${dup.status} ${dup.body.error || ''}`);

console.log(`\n${n - bad}/${n} negative checks passed`);
process.exit(bad ? 1 : 0);
