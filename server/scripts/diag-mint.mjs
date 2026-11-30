import fs from 'node:fs';
import { pub, abi } from '../src/chain.mjs';

const prefix = process.argv[2] || '';
const st = JSON.parse(fs.readFileSync('data/state.json', 'utf8'));
let hit = null;
for (const p of st.players) for (const t of (p.txs || [])) if (t.hash && t.hash.startsWith(prefix)) hit = { who: p.lab.address, t };
if (!hit) { console.log('no record for', prefix); process.exit(0); }
console.log('record', hit.who.slice(0, 10), hit.t.type, hit.t.status);
const rc = await pub.getTransactionReceipt({ hash: hit.t.hash }).catch(() => null);
console.log('chain', rc ? `${rc.status} gas ${rc.gasUsed}` : 'not found');
const stocks = JSON.parse(process.env.STOCKS);
const bal = await pub.readContract({ address: stocks.PVIDIA.token, abi: abi.token, functionName: 'balanceOf', args: [hit.who] });
console.log('balance', (Number(bal) / 1e18).toFixed(2));
