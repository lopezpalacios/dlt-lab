import fs from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
const BASE = 'https://dlt.kameloso.com';
const seat = JSON.parse(fs.readFileSync('paper/seat-013.txt', 'utf8'));
const acc = privateKeyToAccount(seat.privateKey);
let cookie = '';
const j = async (r) => { const s = r.headers.getSetCookie?.() || []; if (s.length) cookie = s.map(c => c.split(';')[0]).join('; '); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const post = (p, b) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(b) }).then(j);

console.log('challenge', (await post('/api/auth/challenge', { address: acc.address })).status);
const ch = await fetch(BASE + '/api/auth/challenge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: acc.address }) }).then(r => r.json());
const sig = await acc.signMessage({ message: ch.message });
console.log('verify', (await post('/api/auth/verify', { address: acc.address, signature: sig })).status);
console.log('register', JSON.stringify((await post('/api/register', { handle: 'seat13' })).body));
const t0 = Date.now();
const f = await post('/api/faucet', {});
console.log('faucet', f.status, JSON.stringify(f.body), 'in', Date.now() - t0, 'ms');
