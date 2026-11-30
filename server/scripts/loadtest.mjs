import fs from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';

const BASE = 'https://dlt.kameloso.com';
const files = fs.readdirSync('paper').filter((f) => /^load5-\d+\.txt$/.test(f)).sort();
const seats = files.map((f) => JSON.parse(fs.readFileSync('paper/' + f, 'utf8')));
const N = Number(process.env.N || seats.length);

async function session(seat) {
  const acc = privateKeyToAccount(seat.privateKey);
  let cookie = '';
  const post = async (p, b) => {
    const r = await fetch(BASE + p, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(b || {}),
    });
    const set = r.headers.getSetCookie?.() || [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const ch = await post('/api/auth/challenge', { address: acc.address });
  const sig = await acc.signMessage({ message: ch.body.message });
  await post('/api/auth/verify', { address: acc.address, signature: sig });
  await post('/api/register', { handle: seat.seat.toLowerCase() });
  return { acc, post, getCookie: () => cookie };
}

const t0 = Date.now();
const sessions = await Promise.all(seats.slice(0, N).map(session));
const tLogin = Date.now() - t0;

const t1 = Date.now();
const results = await Promise.all(sessions.map((s) => s.post('/api/faucet').catch((e) => ({ status: 0, body: { error: String(e) } }))));
const tAccept = Date.now() - t1;

const ok = results.filter((r) => r.status === 200).length;
console.log(`logins ${sessions.length} in ${tLogin} ms | claims accepted ${ok}/${N} in ${tAccept} ms`);

const t2 = Date.now();
let funded = 0;
for (let i = 0; i < 80; i++) {
  const states = await Promise.all(sessions.map((s) => fetch(BASE + '/api/state', { headers: { cookie: s.getCookie() } }).then((r) => r.json()).catch(() => ({}))));
  funded = states.filter((s) => s.me?.funded).length;
  if (funded === N) break;
  await new Promise((r) => setTimeout(r, 2000));
}
console.log(`funded ${funded}/${N} after ${Date.now() - t2} ms`);
