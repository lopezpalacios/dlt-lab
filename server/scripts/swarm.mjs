// 100 wallets at once: start every one concurrently, then have all of them
// transact at the same moment. Reports success, latency and the errors that
// actually came back, not a pass/fail guess.

const BASE = process.env.BASE || 'https://dlt.kameloso.com';
const N = Number(process.env.N || 100);

const stats = { start: [], transfer: [], deposit: [], swap: [], card: [] };
const errors = [];
const pct = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const ms = (t) => Math.round(Number(t) / 1e6);

async function call(cookie, path, method = 'GET', body) {
  const started = process.hrtime.bigint();
  try {
    const r = await fetch(BASE + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await r.text();
    let json = {};
    try { json = JSON.parse(text); } catch { /* html */ }
    return { status: r.status, json, ms: ms(process.hrtime.bigint() - started), set: r.headers.getSetCookie?.() || [] };
  } catch (e) {
    return { status: 0, json: { error: e.message }, ms: ms(process.hrtime.bigint() - started), set: [] };
  }
}

const run = async (kind, fn) => {
  const t0 = Date.now();
  const res = await fn();
  stats[kind].push(res.ms);
  if (res.status !== 200 && res.status !== 201) errors.push(`${kind} ${res.status} ${String(res.json.error || '').slice(0, 70)}`);
  return res;
};

console.log(`starting ${N} wallets concurrently`);
const started = Date.now();
const seats = await Promise.all(Array.from({ length: N }, () => run('start', () => call(null, '/api/try/start', 'POST', {}))));
const okSeats = seats.filter((s) => s.status === 200 && s.set.length);
const cookies = okSeats.map((s) => s.set.map((c) => c.split(';')[0]).join('; '));
console.log(`${cookies.length}/${N} wallets in ${((Date.now() - started) / 1000).toFixed(1)}s`);

// every wallet moves at once, in three waves
console.log('wave 1: transfers');
await Promise.all(cookies.map((c) => run('transfer', () => call(c, '/api/vib/transfer', 'POST', { to: '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c', amount: '1' }))));

console.log('wave 2: deposits');
await Promise.all(cookies.map((c) => run('deposit', () => call(c, '/api/vib/deposit', 'POST', { amount: '10' }))));

console.log('wave 3: swaps');
const dex = await call(cookies[0], '/api/dex/state');
const pool0 = (dex.json.pools || [])[0];
console.log('pool', pool0?.address, 'in', pool0?.symbol0);
await Promise.all(cookies.map((c) => run('swap', () => call(c, '/api/dex/swap', 'POST', { pool: pool0.address, tokenIn: pool0.token0, amount: '2', minOut: '0' }))));

if (process.env.CARDS) {
console.log('wave 4: card mints');
await Promise.all(cookies.map((c) => run('card', () => call(c, '/api/cards/mint', 'POST', { card: { name: 'Swarmling', kind: 'Test Pokemon', stage: 'Basic', evolvesFrom: 'None', hp: 40, typeName: 'Electric', power: 'Load', powerText: 'Runs when called.', attack: 'Burst', attackText: 'Does its damage all at once.', damage: 20, weakness: 'Fighting', resistance: 'Metal', retreat: 1, flavour: 'Spawned by the harness.', illustrator: 'Harness', number: 1, total: 100 } }))));
}

const report = (label, arr) => {
  console.log(`${label.padEnd(9)} n=${String(arr.length).padStart(3)}  p50 ${String(pct(arr, 50)).padStart(6)}ms  p95 ${String(pct(arr, 95)).padStart(6)}ms  max ${String(Math.max(0, ...arr)).padStart(6)}ms`);
};
console.log('\nlatency (wall clock per request)');
for (const k of ['start', 'transfer', 'deposit', 'swap', 'card']) report(k, stats[k]);

const byKind = {};
for (const e of errors) {
  const key = e.split(' ').slice(0, 3).join(' ');
  byKind[key] = (byKind[key] || 0) + 1;
}
console.log(`\nerrors ${errors.length}`);
for (const [k, n] of Object.entries(byKind).sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${n} × ${k}`);

const total = ['start', 'transfer', 'deposit', 'swap', 'card'].reduce((n, k) => n + stats[k].length, 0);
console.log(`\nSWARM ${total - errors.length}/${total} requests succeeded`);
process.exit(errors.length ? 1 : 0);
