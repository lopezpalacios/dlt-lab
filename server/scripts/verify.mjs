// Reads the chain and the session file and decides, per seat, whether each
// exercise was actually completed. This is the grading artifact and the
// pre-session sanity check.

import fs from 'node:fs';
import path from 'node:path';
import { pub, LAB, SWISS, PUNKS, TOKENS, abi } from '../src/chain.mjs';

const E18 = 10n ** 18n;
const STATE = path.resolve('data/state.json');
const OUT_JSON = path.resolve('report.json');
const OUT_CSV = path.resolve('report.csv');

const state = JSON.parse(fs.readFileSync(STATE, 'utf8'));
const players = (state.players || []).filter((p) => p.handle && p.lab?.address);

async function tokenOf(addr) {
  try {
    const t = await pub.readContract({ address: TOKENS, abi: abi.factory, functionName: 'byCreator', args: [addr, 0n] });
    return t === '0x0000000000000000000000000000000000000000' ? null : t;
  } catch {
    return null;
  }
}

let punkIndex = null;
async function punkOwnerMap() {
  if (punkIndex) return punkIndex;
  const minted = Number(await pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'minted' }));
  const ids = Array.from({ length: minted }, (_, i) => BigInt(i + 1));
  const owners = await Promise.all(
    ids.map((id) => pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'ownerOf', args: [id] }).catch(() => null))
  );
  punkIndex = new Map();
  owners.forEach((o, i) => { if (o) punkIndex.set(o.toLowerCase(), i + 1); });
  return punkIndex;
}

async function main() {
  const punks = await punkOwnerMap();
  const rows = [];

  for (const p of players) {
    const addr = p.lab.address;
    const [eth, lab, swiss, token] = await Promise.all([
      pub.getBalance({ address: addr }),
      pub.readContract({ address: LAB, abi: abi.token, functionName: 'balanceOf', args: [addr] }),
      pub.readContract({ address: SWISS, abi: abi.token, functionName: 'balanceOf', args: [addr] }),
      tokenOf(addr),
    ]);

    let supplyHeld = 0n;
    let creator = null;
    if (token) {
      [creator, supplyHeld] = await Promise.all([
        pub.readContract({ address: token, abi: abi.token, functionName: 'creator' }).catch(() => null),
        pub.readContract({ address: token, abi: abi.token, functionName: 'balanceOf', args: [addr] }).catch(() => 0n),
      ]);
    }

    const punk = punks.get(addr.toLowerCase()) || null;
    const answered = Object.keys(p.answers || {}).length;
    const swaps = (p.txs || []).filter((t) => t.type === 'swap').length;

    const checks = {
      gas: eth > 0n && lab >= 1000n * E18,
      factory: Boolean(token) && Boolean(punk),
      trivia: answered === 10,
      exchange: swaps > 0,
    };

    rows.push({
      seat: p.seat || '',
      handle: p.handle,
      address: addr,
      checks,
      passed: Object.values(checks).filter(Boolean).length,
      eth: (Number(eth) / 1e18).toFixed(5),
      lab: (Number(lab) / 1e18).toFixed(2),
      swiss: (Number(swiss) / 1e18).toFixed(2),
      token: token || '',
      tokenCreatorOk: creator ? creator.toLowerCase() === addr.toLowerCase() : false,
      supplyHeld: (Number(supplyHeld) / 1e18).toFixed(0),
      punk: punk || '',
      answered,
      score: p.score || 0,
      swaps,
    });
  }

  rows.sort((a, b) => a.handle.localeCompare(b.handle));

  const head = ['seat', 'handle', 'address', 'gas', 'factory', 'trivia', 'exchange', 'passed', 'eth', 'lab', 'swiss', 'token', 'punk', 'answered', 'score', 'swaps'];
  const csv = [head.join(',')]
    .concat(rows.map((r) => [r.seat, r.handle, r.address, r.checks.gas, r.checks.factory, r.checks.trivia, r.checks.exchange, r.passed, r.eth, r.lab, r.swiss, r.token, r.punk, r.answered, r.score, r.swaps].join(',')))
    .join('\n');
  fs.writeFileSync(OUT_CSV, csv + '\n');
  fs.writeFileSync(OUT_JSON, JSON.stringify(rows, null, 2));

  const w = (s, n) => String(s).padEnd(n);
  console.log('');
  console.log(w('handle', 12) + w('gas', 5) + w('token', 7) + w('punk', 6) + w('quiz', 6) + w('swap', 6) + w('pass', 6) + 'LAB');
  console.log('-'.repeat(58));
  for (const r of rows) {
    console.log(
      w(r.handle, 12) +
      w(r.checks.gas ? 'ok' : '-', 5) +
      w(r.checks.factory && r.token ? 'ok' : '-', 7) +
      w(r.punk ? '#' + r.punk : '-', 6) +
      w(r.answered + '/10', 6) +
      w(r.swaps, 6) +
      w(r.passed + '/4', 6) +
      r.lab
    );
  }

  const full = rows.filter((r) => r.passed === 4).length;
  const badCreator = rows.filter((r) => r.token && !r.tokenCreatorOk).length;
  console.log('-'.repeat(58));
  console.log(`${rows.length} seats, ${full} completed all four`);
  if (badCreator) console.log(`WARNING ${badCreator} token(s) whose creator is not the seat address`);
  console.log(`wrote ${OUT_CSV} and ${OUT_JSON}`);
}

main().catch((e) => { console.error(e.shortMessage || e.message); process.exit(1); });
