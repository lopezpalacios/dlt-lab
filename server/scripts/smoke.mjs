import { privateKeyToAccount } from 'viem/accounts';

const BASE = process.env.BASE || 'http://127.0.0.1:3002';
const ADMIN = process.env.ADMIN_TOKEN || 'dev';
const PK = '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a';

const account = privateKeyToAccount(PK);
let cookie = '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(`FAIL ${m}`); n++; console.log('  ✓', m); };

async function post(path, body = {}, headers = {}) {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
    body: JSON.stringify(body),
  });
  const set = r.headers.getSetCookie?.() || [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const get = async (p) => fetch(BASE + p, { headers: cookie ? { cookie } : {} }).then((r) => r.json());
const admin = (phase) => post('/api/admin/phase', { phase }, { 'x-admin-token': ADMIN });

async function main() {
  console.log('\n— identity');
  const ch = await post('/api/auth/challenge', { address: account.address });
  const sig = await account.signMessage({ message: ch.data.message });
  const v = await post('/api/auth/verify', { address: account.address, signature: sig });
  ok(v.status === 200, 'login');
  ok((await post('/api/register', { handle: 'jordan' })).status === 200, 'register');

  console.log('\n— provisioning');
  let me = null;
  for (let i = 0; i < 90; i++) {
    me = (await get('/api/state')).me;
    if (me && BigInt(me.lab) > 0n) break;
    await wait(1000);
  }
  ok(me && BigInt(me.lab) > 0n, `lab wallet funded with ${me.lab} wei of LAB`);

  console.log('\n— gas pot');
  await admin('GAS');
  const f = await post('/api/fund');
  ok(f.status === 200 && f.data.cardId > 0, `backed the pot, card #${f.data.cardId}`);
  const card = await fetch(`${BASE}/api/card?id=${f.data.cardId}`).then((r) => r.json());
  ok((card.svg || '').startsWith('<svg'), 'backer card renders');
  const g = (await get('/api/state')).gas;
  console.log(`    pot: ${(Number(g.raised) / 1e18).toFixed(4)} / ${(Number(g.goal) / 1e18).toFixed(4)} ETH`);

  console.log('\n— factory');
  await admin('FACTORY');
  const t = await post('/api/factory/token', { name: 'Alpine Coin', symbol: 'ALP', supply: 1000000 });
  if (t.status !== 200) console.log('    response:', JSON.stringify(t.data));
  ok(t.status === 200 && !!t.data.token, `token ${t.data.token?.symbol} at ${t.data.token?.address?.slice(0, 10)}…`);
  const pk = await post('/api/factory/punk');
  ok(pk.status === 200, `punk #${pk.data.punk?.id}`);

  const meta = await fetch(`${BASE}/api/punk?id=${pk.data.punk.id}`).then((r) => r.json());
  ok(meta.svg && meta.svg.startsWith('<svg'), 'punk SVG renders');

  console.log('\n— trivia');
  await admin('TRIVIA');
  await wait(400);
  const st = await get('/api/state');
  ok(st.me.question.options.length === 4, 'question delivered');
  ok((await post('/api/answer', { q: st.me.question.index, choice: 0 })).status === 200, 'answered');

  console.log('\n— exchange');
  await admin('EXCHANGE');
  await wait(300);
  const pub = await get('/api/state');
  ok(Math.abs(pub.pools.A.price - 1) < 0.01, 'pool A at 1.00');
  ok(Math.abs(pub.pools.B.price - 1.3) < 0.01, 'pool B at 1.30');

  const q = await fetch(`${BASE}/api/quote?pool=${pub.pools.A.address}&tokenIn=LAB&amount=100`).then((r) => r.json());
  ok(Number(q.amountOut) > 0, `quote 100 LAB -> ${(Number(q.amountOut) / 1e18).toFixed(2)} SWISS`);

  // Swiss is cheap in B (1.30 per LAB) and dear in A (1.00), so buy in B, sell in A.
  const startLab = BigInt((await get('/api/state')).me.lab);
  const sw = await post('/api/swap', { pool: pub.pools.B.address, tokenIn: 'LAB', amount: 100 });
  ok(sw.status === 200, 'bought swiss where it is cheap (market B)');
  await wait(2500);

  const swissNow = BigInt((await get('/api/state')).me.swiss);
  ok(swissNow > 0n, `holding ${(Number(swissNow) / 1e18).toFixed(2)} SWISS`);

  const sellAmount = Number(swissNow / 10n ** 12n) / 1e6;
  const sw2 = await post('/api/swap', { pool: pub.pools.A.address, tokenIn: 'SWISS', amount: sellAmount });
  ok(sw2.status === 200, 'sold it where it is dear (market A)');
  await wait(2500);

  const me2 = (await get('/api/state')).me;
  const endLab = BigInt(me2.lab);
  console.log(`    ${(Number(startLab) / 1e18).toFixed(2)} LAB -> ${(Number(endLab) / 1e18).toFixed(2)} LAB`);
  ok(endLab > startLab, 'the arbitrage paid');

  console.log('\n— ceremony');
  ok((await admin('CEREMONY')).status === 200, 'ceremony');
  const end = await get('/api/state');
  ok(!!end.winners.trivia, 'trivia winner');

  console.log(`\nALL GREEN — ${n} checks\n`);
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
