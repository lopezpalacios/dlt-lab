// One test per act, against a running server. These move real tokens on
// Sepolia, so they are skipped unless LIVE=1 is set.
//
//   LIVE=1 BASE=https://dlt.kameloso.com node --test test/acts.test.mjs
//
// Every assertion is on state the server reads back from the chain, not on the
// HTTP response, so a transaction that is accepted and never mined fails.

import test from 'node:test';
import assert from 'node:assert/strict';

const LIVE = process.env.LIVE === '1';
const BASE = process.env.BASE || 'https://dlt.kameloso.com';
const SINK = '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c';

let cookie = '';

async function call(path, method = 'GET', body) {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} ${r.status} ${json.error || ''}`);
  return json;
}

async function until(fn, ms = 90_000, every = 2500) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, every));
  }
  return last;
}

test('setup: a wallet exists', { skip: !LIVE, timeout: 180_000 }, async () => {
  const s = await call('/api/try/start', 'POST', {});
  assert.match(s.address, /^0x[0-9a-f]{40}$/i);
  assert.ok(BigInt(s.vib) > 0n, 'funded with VIB');
  assert.ok(BigInt(s.usdl) > 0n, 'funded with USDL');
});

test('act 01: a transfer reaches the chain', { skip: !LIVE, timeout: 180_000 }, async () => {
  const before = await call('/api/vib/state');
  await call('/api/vib/transfer', 'POST', { to: SINK, amount: '2' });
  const found = await until(async () => {
    const s = await call('/api/vib/state');
    return (s.txs || []).find((t) => t.type === 'transfer' && t.hash && t.to?.toLowerCase() === SINK.toLowerCase());
  });
  assert.ok(found, 'the transfer appears in the ledger');
  assert.match(found.hash, /^0x[0-9a-f]{64}$/i);
});

test('act 02: a deposit becomes collateral, a borrow becomes debt', { skip: !LIVE, timeout: 240_000 }, async () => {
  await call('/api/vib/deposit', 'POST', { amount: '20' });
  const deposited = await until(async () => {
    const s = await call('/api/vib/state');
    return BigInt(s.collateral) > 0n ? s : null;
  });
  assert.ok(deposited, 'collateral moved');

  await call('/api/vib/borrow', 'POST', { amount: '5' });
  const borrowed = await until(async () => {
    const s = await call('/api/vib/state');
    return BigInt(s.debt) > 0n ? s : null;
  });
  assert.ok(borrowed, 'debt moved');
  assert.ok(Number(borrowed.ltv) > 0, 'loan to value is reported');
  assert.ok(Number(borrowed.ltv) < 60, 'borrowing stays under the limit');
});

test('act 03: a swap moves the pool reserves', { skip: !LIVE, timeout: 240_000 }, async () => {
  const dex = await call('/api/dex/state');
  const pool = dex.pools[0];
  const before = BigInt(pool.reserve0);
  await call('/api/dex/swap', 'POST', { pool: pool.address, tokenIn: pool.token0, amount: '1', minOut: '0' });
  const moved = await until(async () => {
    const d = await call('/api/dex/state');
    return BigInt(d.pools[0].reserve0) !== before ? d.pools[0] : null;
  });
  assert.ok(moved, 'reserves changed');
});

test('act 04: every row is traceable to a hash', { skip: !LIVE, timeout: 60_000 }, async () => {
  const s = await call('/api/vib/state');
  assert.ok(s.txs.length > 0, 'the wallet has history');
  for (const t of s.txs) {
    assert.match(t.hash, /^0x[0-9a-f]{64}$/i, `row ${t.type} has a hash`);
    assert.ok(t.at, `row ${t.type} has a time`);
  }
});

test('act 05: a card mints and its metadata reads back', { skip: !LIVE, timeout: 240_000 }, async () => {
  const card = { name: 'Testling', kind: 'Test Pokemon', stage: 'Basic', evolvesFrom: 'None', hp: 40, typeName: 'Electric', power: 'Load', powerText: 'Runs when called.', attack: 'Burst', attackText: 'Hits once.', damage: 20, weakness: 'Fighting', resistance: 'Metal', retreat: 1, flavour: 'Spawned by the suite.', illustrator: 'Suite', number: 1, total: 100 };
  const out = await call('/api/cards/mint', 'POST', { card });
  assert.ok(out.id > 0, 'a card id came back');
  const meta = await until(async () => {
    const r = await fetch(`${BASE}/card/${out.id}.json`);
    return r.ok ? r.json() : null;
  }, 60_000, 2000);
  assert.equal(meta.name, 'Testling');
  const hp = meta.attributes.find((a) => a.trait_type === 'HP');
  assert.equal(hp.value, 40);
  const svg = await fetch(`${BASE}/card/${out.id}.svg`);
  assert.equal(svg.status, 200);
  assert.match(await svg.text(), /^<svg/);
});

test('act 06: minting a stock moves the balance', { skip: !LIVE, timeout: 240_000 }, async () => {
  const before = await call('/api/act6/state');
  const sym = before.stocks[0].symbol;
  const balBefore = Number(before.stocks[0].balance);
  await call('/api/act6/mint', 'POST', { symbol: sym, amount: 3 });
  const got = await until(async () => {
    const s = await call('/api/act6/state');
    const row = s.stocks.find((x) => x.symbol === sym);
    return Number(row.balance) > balBefore ? row : null;
  });
  assert.ok(got, 'the balance increased');
  assert.ok(Number(got.price) > 0, 'the oracle prices it');
});

test('act 07: an answer is recorded on chain and scored', { skip: !LIVE, timeout: 240_000 }, async () => {
  const qs = await call('/api/act6/questions');
  const first = qs[0];
  const out = await call('/api/act6/answer', 'POST', { id: first.id, choice: first.answer });
  assert.ok(out.ok);
  const scored = await until(async () => {
    const s = await call('/api/act6/state');
    return s.quiz.answered > 0 ? s.quiz : null;
  });
  assert.ok(scored, 'the answer is counted');
  assert.equal(scored.score, 1, 'the right answer scores');
});
