const BASE = 'https://dlt.kameloso.com';
let cookie = '';
const call = async (path, method = 'GET', body) => {
  const r = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const start = await call('/api/try/start', 'POST', {});
console.log('start', start.status, JSON.stringify(start.body).slice(0, 180));
const st = await call('/api/vib/state');
console.log('state', st.status, st.body.error || '', 'vib', st.body.vib, 'usdl', st.body.usdl);
const tx = await call('/api/vib/transfer', 'POST', { to: '0xBd88D2D2C94513a340b6de13F9F03Fc692b7698c', amount: '12.5' });
console.log('transfer', tx.status, tx.body.error || tx.body.hash);
const dep = await call('/api/vib/deposit', 'POST', { amount: '50' });
console.log('deposit', dep.status, dep.body.error || dep.body.hash);
console.log('cookie set:', Boolean(cookie));
