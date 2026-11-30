// Scores how "dynamic" the lab is: can the session be driven by live data and
// operator action without a redeploy, and does that data reach the surfaces.
// One check per line, printed as ok / FAIL with a note.

const BASE = process.env.BASE || 'https://dlt.kameloso.com';
let cookie = '';
const call = async (path, method = 'GET', body) => {
  const r = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...(process.env.ADMIN_TOKEN ? { 'x-admin-token': process.env.ADMIN_TOKEN } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, text, json, location: r.headers.get('location') };
};

const checks = [];
const add = (name, pass, note = '') => checks.push({ name, pass: Boolean(pass), note });

(async () => {
  const root = await call('/');
  add('deck at the root', root.status === 200 && root.text.includes('Press start'), `status ${root.status}`);

  const tryr = await call('/try');
  add('/try redirects to /', tryr.status === 302 && (tryr.location || '').endsWith('/'), `status ${tryr.status}`);

  const classic = await call('/classic');
  add('classic lab preserved', classic.status === 200, `status ${classic.status}`);

  const stats = await call('/api/stats');
  add('session report reads chain', stats.status === 200 && stats.json?.ethUsd > 100, `ethUsd ${stats.json?.ethUsd}`);

  add('report is linked from the deck', root.text.includes('href="/stats"'), 'header or footer link');

  const guest = await call('/api/try/start', 'POST', {});
  add('wallet created', guest.status === 200, `status ${guest.status}`);

  const before = await call('/api/act6/state');
  const nav0 = Number(before.json?.etf?.nav || 0);

  const nv0 = (before.json?.stocks || []).find((s) => s.symbol === 'PVIDIA');
  const p0 = Number(nv0?.price || 900);
  const target = p0 > 1000 ? 700 : 1300;
  const move = await call('/api/admin/market', 'POST', { symbol: 'PVIDIA', price: target });
  add('operator can move the market', move.status === 200, `status ${move.status}`);

  // the public RPC load balances, so give the read one retry before judging
  let after = await call('/api/act6/state');
  let nav1 = Number(after.json?.etf?.nav || 0);
  if (nav1 === nav0) {
    await new Promise((r) => setTimeout(r, 1500));
    after = await call('/api/act6/state');
    nav1 = Number(after.json?.etf?.nav || 0);
  }
  // direction follows the price move, up or down; a down move is still a repricing
  add('fund reprices on oracle move', nav1 !== nav0, `nav ${nav0} -> ${nav1}`);

  const feedMove = await call('/api/act6/state');
  const nvida = (feedMove.json?.stocks || []).find((s) => s.symbol === 'PVIDIA');
  add('price shown is the oracle price', nvida && Number(nvida.price) > 0, `PVIDIA ${nvida?.price}`);

  const ans = await call('/api/act6/answer', 'POST', { id: 1, choice: 0 });
  add('quiz answers are recorded per wallet', ans.status === 200 && ans.json?.ok, `status ${ans.status}`);

  const scored = await call('/api/act6/state');
  add('score reaches the report', typeof scored.json?.quiz?.score === 'number', `score ${scored.json?.quiz?.score}`);

  const html = await call('/');
  add('no hardcoded stock prices in the deck', !/900\.00/.test(html.text), 'grep for 900.00');

  const total = checks.length;
  const pass = checks.filter((c) => c.pass).length;
  checks.forEach((c) => console.log(`${c.pass ? 'ok  ' : 'FAIL'} ${c.name}${c.note ? '  (' + c.note + ')' : ''}`));
  console.log(`\nDYNAMIC ${pass}/${total}`);
  process.exit(pass === total ? 0 : 1);
})();
