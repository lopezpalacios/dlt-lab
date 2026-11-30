const BASE = 'https://dlt.kameloso.com';
async function session() {
  let cookie = '';
  const call = async (path, method = 'GET', body) => {
    const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.getSetCookie?.() || [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const start = await call('/api/try/start', 'POST', {});
  return { call, address: start.body.address };
}
const a = await session();
const b = await session();
console.log('A', a.address.slice(0, 10), 'B', b.address.slice(0, 10));
const send = await a.call('/api/vib/transfer', 'POST', { to: b.address, amount: '3' });
console.log('transfer', send.status, send.body.error || send.body.hash?.slice(0, 12));
for (let i = 0; i < 6; i++) {
  await new Promise((r) => setTimeout(r, 3000));
  const st = await b.call('/api/vib/state');
  const got = (st.body.txs || []).filter((t) => t.type === 'received');
  const three = got.find((t) => /3(\.0+)? VIB/.test(t.detail));
  if (three) {
    console.log('B sees the 3 VIB after', (i + 1) * 3, 's:', JSON.stringify(three));
    console.log('all received:', JSON.stringify(got.map((t) => t.detail)));
    break;
  }
  if (i === 5) console.log('not yet; received so far:', JSON.stringify(got.map((t) => t.detail)));
}
await b.close?.();
