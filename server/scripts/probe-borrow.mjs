const BASE = 'https://dlt.kameloso.com';
let cookie = '';
const call = async (path, method = 'GET', body) => {
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const start = await call('/api/try/start', 'POST', {});
const s0 = start.body;
console.log('price', Number(s0.price) / 1e18, 'USDL per gram', '| eth', Number(s0.eth) / 1e18, '| vib', Number(s0.vib) / 1e18);
const d = await call('/api/vib/deposit', 'POST', { amount: '50' });
console.log('deposit', d.status, (d.body.error || d.body.hash || '').slice(0, 120));
const b = await call('/api/vib/borrow', 'POST', { amount: '10' });
console.log('borrow 10', b.status, b.body.error || b.body.hash?.slice(0, 12));
const s = (await call('/api/vib/state')).body;
console.log('collateral', Number(s.collateral) / 1e18, 'debt', Number(s.debt) / 1e18, 'ltv', Number(s.ltv).toFixed(0) + '%');
const over = await call('/api/vib/borrow', 'POST', { amount: '50' });
console.log('over-borrow', over.status, (over.body.error || '').slice(0, 60));
