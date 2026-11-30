const BASE = 'https://dlt.kameloso.com';
let cookie = '';
const call = async (path, method = 'GET', body) => {
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const j = await r.json().catch(() => ({}));
  return { status: r.status, body: j };
};
await call('/api/try/start', 'POST', {});
const dex = (await call('/api/dex/state')).body;
const pool = dex.pools.find((p) => p.tradable);
const q = (await call('/api/dex/quote', 'POST', { pool: pool.address, tokenIn: pool.token0, amount: '5' })).body;
console.log('quote', (Number(q.amountOut) / 1e18).toFixed(4), 'impact', q.impact.toFixed(3));
const minOut = String(Math.floor(Number(q.amountOut) * 0.995));
const sw = await call('/api/dex/swap', 'POST', { pool: pool.address, tokenIn: pool.token0, amount: '5', minOut });
console.log('swap', sw.status, sw.body.error ? sw.body.error.slice(0, 160) : sw.body.hash);
const after = (await call('/api/dex/state')).body;
console.log('balances', (Number(after.balances.usdl) / 1e18).toFixed(2), 'USDL /', (Number(after.balances.vib) / 1e18).toFixed(2), 'VIB | swaps', after.stats.swaps);
