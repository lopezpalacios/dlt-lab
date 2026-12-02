import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { units, scoreFrom, summariseTxs, highlights, cardForChain } from './logic.mjs';
import { EventEmitter } from 'node:events';
import {
  pub, relayer, LAB, SWISS, PUNKS, TOKENS, POOLS, POOL_A, POOL_B, GASFUND, ETH_USD, QUIZ, CARDS, abi,
  sendRelayer, fundEth, walletFor, wait,
} from './chain.mjs';

const DATA = path.resolve('data');
fs.mkdirSync(DATA, { recursive: true });
const EXPLORER = process.env.EXPLORER || 'https://sepolia.etherscan.io';
const questions = JSON.parse(fs.readFileSync(path.join(DATA, 'questions.json'), 'utf8'));

// Seat cards: the key printed on the QR is also held here, so the same address
// is both the student's wallet and the one the server signs from.
const SEATS = (() => {
  try { return JSON.parse(fs.readFileSync(path.resolve('seats.json'), 'utf8')); } catch { return {}; }
})();

export const bus = new EventEmitter();
export const QUESTION_MS = 6000;
const E18 = 10n ** 18n;
const now = () => Date.now();

export const GAS_AMOUNT = BigInt(process.env.GAS_AMOUNT_WEI || '100000000000000');

export const S = {
  phase: 'LOBBY',
  phaseAt: now(),
  players: new Map(),
  trivia: { startedAt: 0, n: questions.length },
  winners: {},
  admin: null,
  pools: {},
  gas: { goal: '0', raised: '0', backers: 0, funded: false },
  feed: [],
  lastError: null,
};

const rnd = (n) => crypto.randomBytes(n).toString('hex');
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function save() {
  const snap = {
    phase: S.phase,
    phaseAt: S.phaseAt,
    players: [...S.players.values()],
    trivia: S.trivia,
    winners: S.winners,
    admin: S.admin,
    feed: S.feed.slice(0, 40),
  };
  fs.writeFileSync(path.join(DATA, 'state.json'), JSON.stringify(snap, null, 2));
}

export function load() {
  const f = path.join(DATA, 'state.json');
  if (!fs.existsSync(f)) return false;
  try {
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    S.phase = s.phase || 'LOBBY';
    S.phaseAt = s.phaseAt || now();
    S.players = new Map((s.players || []).map((p) => [p.address, p]));
    S.trivia = s.trivia || S.trivia;
    S.winners = s.winners || {};
    S.admin = s.admin || null;
    S.feed = s.feed || [];
    return true;
  } catch {
    return false;
  }
}

export function adminList() {
  return String(process.env.ADMIN_ADDRESSES || '')
    .toLowerCase()
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

export function isAdmin(address) {
  if (!address) return false;
  const a = String(address).toLowerCase();
  return adminList().includes(a) || S.admin === a;
}

export function adminClaimed() {
  return Boolean(S.admin) || adminList().length > 0;
}

export function claimAdmin(address) {
  if (adminClaimed()) return false;
  S.admin = String(address).toLowerCase();
  save();
  feed('admin', 'host claimed');
  return true;
}

function recordTx(p, type, hash, detail) {
  p.txs = p.txs || [];
  p.txs.push({ type, hash, detail: detail || '', at: Date.now() });
  if (p.txs.length > 25) p.txs = p.txs.slice(-25);
}

export function feed(type, text) {
  S.feed.unshift({ type, text, at: now() });
  S.feed.length = Math.min(S.feed.length, 40);
}

// ------------------------------------------------------------------- account

export function playerAt(address) {
  return S.players.get(String(address).toLowerCase()) || null;
}

export async function register(address, handle) {
  const a = String(address).toLowerCase();
  if (handle) {
    const wanted = String(handle).trim().toLowerCase();
    for (const other of S.players.values()) {
      if (other.address !== a && other.handle.toLowerCase() === wanted) throw new Error('that handle is taken');
    }
  }
  let p = S.players.get(a);
  if (p && SEATS[a] && p.lab.address.toLowerCase() !== a) {
    // migrate an existing player onto its seat card address
    p.lab = { pk: SEATS[a].pk, address: SEATS[a].address };
    p.seat = true;
    save();
  }
  if (p) {
    if (handle && handle !== p.handle) {
      p.handle = handle;
      save();
    }
    return p;
  }
  const seat = SEATS[a];
  const pk = seat ? seat.pk : generatePrivateKey();
  const account = privateKeyToAccount(pk);
  p = {
    address: a,
    handle: String(handle || '').slice(0, 20) || short(a),
    seat: Boolean(seat),
    lab: { pk, address: seat ? seat.address : account.address },
    token: null,
    punk: null,
    score: 0,
    answers: {},
    labBal: '0',
    swissBal: '0',
    trades: 0,
    pool: null,
    ready: false,
    createdAt: now(),
  };
  S.players.set(a, p);
  save();
  feed('join', `${p.handle} joined`);
  return p;
}

const claimQueue = [];
let claimTimer = null;

export async function claimFaucet(p) {
  if (p.faucetAt) throw new Error('this wallet already claimed');
  if (p.claiming) throw new Error('a claim is already running for this wallet');
  p.claiming = true;
  p.claimingAt = Date.now();
  p.txs = p.txs || [];
  save();

  const eth = BigInt(process.env.LAB_FUND_WEI || '500000000000000');

  // seats are usually pre-funded, so the live claim only needs the LAB drop
  if ((await pub.getBalance({ address: p.lab.address })) === 0n) {
    const h = await fundEth(p.lab.address, eth);
    p.txs.push({ type: 'faucet', hash: h, detail: `${Number(eth) / 1e18} ETH`, at: Date.now() });
    save();
  }

  claimQueue.push(p);
  if (!claimTimer) claimTimer = setTimeout(flushClaims, 1500);
  return { pending: true };
}

// One airdrop transaction for up to 24 seats. 200 claims become a handful of
// transactions instead of 200, which is the difference between a two minute
// queue and a three second one.
async function flushClaims() {
  claimTimer = null;
  const batch = claimQueue.splice(0, 24);
  if (!batch.length) return;

  const addrs = batch.map((p) => p.lab.address);
  try {
    const h = await sendRelayer(LAB, abi.token, 'airdrop', [addrs, 1_000n * E18]);
    for (const p of batch) p.txs.push({ type: 'faucet', hash: h, detail: '1000 LAB', at: Date.now() });
    save();
    // settle in parallel: do not hold the next batch behind this receipt
    settleClaims(batch, h).catch((e) => console.error('[faucet] settle', e?.shortMessage || e?.message));
  } catch (e) {
    S.lastError = String(e?.shortMessage || e?.message);
    console.error('[faucet] batch', S.lastError);
    for (const p of batch) p.claiming = false;
    save();
  }

  if (claimQueue.length && !claimTimer) claimTimer = setTimeout(flushClaims, 400);
}

async function settleClaims(batch, hash) {
  const r = await wait(hash);
  if (r.status !== 'success') throw new Error('airdrop reverted');
  for (const p of batch) {
    p.faucetAt = Date.now();
    p.ready = true;
    p.claiming = false;
    await refresh(p);
    feed('faucet', `${p.handle} claimed gas`);
  }
  save();
}

// ------------------------------------------------------------ chain watcher
// Everything that touches a wallet from the outside: a classmate sending VIB,
// the airdrop, a swap leg. Signed-by-us transactions are recorded locally, so
// this fills in the rest by reading the chain every few seconds.

const CHAIN_TXS = new Map(); // hash -> event
let scanCursor = null;
let blockTimes = new Map();

export async function syncChain() {
  try {
    const head = Number(await pub.getBlockNumber());
    const from = scanCursor ? Math.max(scanCursor, head - 120) : head - 120;
    if (from > head) return;

    // Some providers cap eth_getLogs by block range, so the scan walks the
    // window in slices. 200 is fine on public endpoints; set LOG_CHUNK lower
    // if you move to a provider with a tighter cap.
    const CHUNK = Number(process.env.LOG_CHUNK || 200);
    const transferEvent = abi.erc20.find((x) => x.type === 'event' && x.name === 'Transfer');
    for (let start = from; start <= head; start += CHUNK) {
      const end = Math.min(start + CHUNK - 1, head);
      for (const token of [VIB, USDL]) {
        const logs = await pub.getLogs({
          address: token,
          event: transferEvent,
          fromBlock: BigInt(start),
          toBlock: BigInt(end),
        }).catch(() => []);
        for (const log of logs) {
          const key = `${log.transactionHash}-${log.logIndex}`;
          if (CHAIN_TXS.has(key)) continue;
          CHAIN_TXS.set(key, {
            key,
            hash: log.transactionHash,
            token: token.toLowerCase(),
            from: String(log.args.from).toLowerCase(),
            to: String(log.args.to).toLowerCase(),
            value: log.args.value,
            block: Number(log.blockNumber),
          });
        }
      }
    }
    scanCursor = head + 1;
    if (CHAIN_TXS.size > 4000) {
      const drop = [...CHAIN_TXS.keys()].slice(0, CHAIN_TXS.size - 4000);
      drop.forEach((k) => CHAIN_TXS.delete(k));
    }
  } catch (e) {
    console.error('[chain]', e?.shortMessage || e?.message);
  }
}

// Incoming transfers for one wallet, read from the log index the watcher keeps.
async function externalTxs(p) {
  const me = p.lab.address.toLowerCase();
  const out = [];
  for (const t of CHAIN_TXS.values()) {
    if (t.to !== me) continue;
    if (!blockTimes.has(t.block)) {
      const b = await pub.getBlock({ blockNumber: BigInt(t.block) }).catch(() => null);
      blockTimes.set(t.block, b ? Number(b.timestamp) * 1000 : Date.now());
    }
    const amount = Number(t.value) / 1e18;
    out.push({
      type: 'received',
      hash: t.hash,
      detail: `${amount.toLocaleString('en-CH', { maximumFractionDigits: 4 })} ${t.token === VIB.toLowerCase() ? 'CAB' : 'USDL'}`,
      to: t.from, // the column shows the counterparty, which for an inbound row is the sender
      from: t.from,
      at: blockTimes.get(t.block),
      block: t.block,
      status: 'success',
    });
  }
  return out;
}

const pool = [];
let filling = false;
let lastUser = 0;

export function noteUser() { lastUser = Date.now(); }
let warming = 0;
const POOL_TARGET = Number(process.env.POOL_TARGET ?? 0); // warming is opt-in: it burns provider quota

export function poolSize() {
  return pool.length;
}

export async function warmPool(target = POOL_TARGET) {
  if (filling) return pool.length;
  filling = true;
  try {
    while (pool.length + warming < target) {
      // a student pressing a button outranks pre-warming the pool
      while (Date.now() - lastUser < 4000) await new Promise((r) => setTimeout(r, 1000));
      const bal = await pub.getBalance({ address: relayer.account.address }).catch(() => 0n);
      if (bal < 3000000000000000n) break; // keep a little back for the session
      const wave = Math.min(20, target - pool.length - warming);
      const made = await Promise.all(Array.from({ length: wave }, () => createGuest({ await: false }).catch(() => null)));
      for (const p of made.filter(Boolean)) {
        warming += 1;
        // a wallet only enters the pool once its funding is mined and readable
        wait(p.readyHash)
          .then(async (rc) => {
            if (rc.status !== 'success') return;
            for (let i = 0; i < 10; i++) {
              // all three are needed: both tokens, and ether to pay for the moves
              const [vib, usdl, eth] = await Promise.all([
                pub.readContract({ address: VIB, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }).catch(() => 0n),
                pub.readContract({ address: USDL, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }).catch(() => 0n),
                pub.getBalance({ address: p.lab.address }).catch(() => 0n),
              ]);
              if (vib > 0n && usdl > 0n && eth > 0n) { pool.push(p); return; }
              await new Promise((r) => setTimeout(r, 1000));
            }
          })
          .catch(() => {})
          .finally(() => { warming -= 1; });
      }
    }
  } finally {
    filling = false;
  }
  return pool.length;
}

export async function startGuest() {
  warmPool().catch(() => {});
  const ready = pool.shift();
  if (ready) {
    refresh(ready).catch(() => {});
    return ready;
  }
  return createGuest();
}

// ------------------------------------------------------------------- feeds
// A feed older than the vault's freshness window prices at zero, which empties
// the fund silently. Restamp them before that can happen.

export async function refreshFeeds() {
  const out = [];
  for (const sym of Object.keys(STOCKS)) {
    const f = STOCKS[sym].feed;
    try {
      const r = await pub.readContract({ address: f, abi: abi.feed, functionName: 'latestRoundData' });
      const age = Date.now() / 1000 - Number(r[3]);
      if (age > 20 * 3600) {
        const h = await sendRelayer(f, abi.aggregator, 'setPrice', [r[1]]);
        out.push(`${sym} restamped`);
        await h;
      }
    } catch (e) { out.push(`${sym} failed: ${e.message.slice(0, 40)}`); }
  }
  feed('feeds', out.join(', ') || 'all fresh');
  return out;
}

// ------------------------------------------------------------------ report
// Everything the room did, cross-checked against the chain. Receipts are read
// once per hash and cached, so a report refresh is cheap after the first run.

const gasCache = new Map();
let statsCache = { at: 0, data: null };

async function receiptGas(hash) {
  if (gasCache.has(hash)) return gasCache.get(hash);
  const r = await pub.getTransactionReceipt({ hash }).catch(() => null);
  const v = r ? { gasUsed: Number(r.gasUsed), gasPrice: Number(r.effectiveGasPrice || r.gasPrice || 0n) } : null;
  if (v) gasCache.set(hash, v);
  return v;
}

export async function sessionStats() {
  if (statsCache.data && Date.now() - statsCache.at < 120000) return statsCache.data;

  const players = [...S.players.values()];
  const txs = [];
  for (const p of players) for (const t of (p.txs || [])) txs.push({ ...t, handle: p.handle, who: p.lab.address });

  const hashes = [...new Set(txs.map((t) => t.hash).filter(Boolean))].slice(0, 400);
  const gasByHash = new Map();
  for (let i = 0; i < hashes.length; i += 25) {
    const part = hashes.slice(i, i + 25);
    const got = await Promise.all(part.map((h) => receiptGas(h)));
    got.forEach((v, j) => { if (v) gasByHash.set(part[j], v); });
  }

  const agg = summariseTxs(txs, (h) => gasByHash.get(h) || null);
  const gasWei = agg.gasWei;
  const gasTxs = agg.gasTxs;
  const byType = agg.byType;
  const valueMoved = agg.valueMoved;
  const hl = highlights(txs);
  const busiest = hl.busiest ? [String(hl.busiest.at / 60000), hl.busiest.count] : null;
  const topWallet = hl.topWallet ? [hl.topWallet.who, hl.topWallet.count] : null;
  const times = txs.map((t) => t.at).filter(Boolean).sort((a, b) => a - b);

  // chain truth
  const [punksMinted, tokensDeployed, vibSupply, usdlSupply, block, gasPrice, ethUsd] = await Promise.all([
    pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'minted' }).catch(() => 0n),
    pub.readContract({ address: TOKENS, abi: abi.factory, functionName: 'count' }).catch(() => 0n),
    pub.readContract({ address: VIB, abi: abi.token, functionName: 'totalSupply' }).catch(() => 0n),
    pub.readContract({ address: USDL, abi: abi.token, functionName: 'totalSupply' }).catch(() => 0n),
    pub.getBlockNumber().catch(() => 0n),
    pub.getGasPrice().catch(() => 0n),
    pub.readContract({ address: ETH_USD, abi: abi.feed, functionName: 'latestRoundData' }).catch(() => [0n, 0n, 0n, 0n, 0n]),
  ]);
  const ethPrice = Number(ethUsd[1]) / 1e8;

  const [nav, shares] = await Promise.all([
    pub.readContract({ address: ETF, abi: abi.etf, functionName: 'nav' }).catch(() => 0n),
    pub.readContract({ address: ETF, abi: abi.etf, functionName: 'totalSupply' }).catch(() => 0n),
  ]);

  const data = {
    generatedAt: Date.now(),
    block: Number(block),
    ethUsd: ethPrice,
    gasPriceWei: Number(gasPrice),
    wallets: players.length,
    funded: players.filter((p) => p.ready || p.guest || p.faucetAt).length,
    interactions: txs.length,
    gasTxs,
    gasWei: Number(gasWei),
    gasEth: Number(gasWei) / 1e18,
    gasUsd: (Number(gasWei) / 1e18) * ethPrice,
    tokensDeployed: Number(tokensDeployed),
    punksMinted: Number(punksMinted),
    vibSupply: Number(vibSupply) / 1e18,
    usdlSupply: Number(usdlSupply) / 1e18,
    etfNav: Number(nav) / 1e18,
    etfShares: Number(shares) / 1e18,
    valueMoved,
    byType,
    busiest: busiest ? { count: busiest[1], at: Number(busiest[0]) * 60000 } : null,
    topWallet: topWallet ? { who: topWallet[0], count: topWallet[1] } : null,
    firstAt: times[0] || null,
    lastAt: times[times.length - 1] || null,
    perMinute: hl.perMinute,
  };
  statsCache = { at: Date.now(), data };
  return data;
}

// -------------------------------------------------------------------- act 6
// Mock equities with Chainlink-shaped feeds, and a fund that prices itself.
export const ETF = process.env.ETF;
export const STOCKS = (() => {
  try { return JSON.parse(process.env.STOCKS || '{}'); } catch { return {}; }
})();

export async function act6State(p) {
  const symbols = Object.keys(STOCKS);
  const rows = [];
  for (const sym of symbols) {
    const s = STOCKS[sym];
    const [price, bal, feedData] = await Promise.all([
      pub.readContract({ address: ETF, abi: abi.etf, functionName: 'priceOf', args: [BigInt(symbols.indexOf(sym))] }).catch(() => 0n),
      pub.readContract({ address: s.token, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }).catch(() => 0n),
      pub.readContract({ address: s.feed, abi: abi.feed, functionName: 'latestRoundData' }).catch(() => [0n, 0n, 0n, 0n, 0n]),
    ]);
    rows.push({
      symbol: sym,
      token: s.token,
      feed: s.feed,
      price: (Number(price) / 1e18).toFixed(2),
      balance: (Number(bal) / 1e18).toFixed(2),
      updated: Number(feedData[3]) * 1000,
    });
  }
  // fund weights and the notional the player is holding
  const held = await Promise.all(symbols.map(async (sym) => {
    const s = STOCKS[sym];
    const [inFund, price] = await Promise.all([
      pub.readContract({ address: s.token, abi: abi.token, functionName: 'balanceOf', args: [ETF] }).catch(() => 0n),
      pub.readContract({ address: ETF, abi: abi.etf, functionName: 'priceOf', args: [BigInt(symbols.indexOf(sym))] }).catch(() => 0n),
    ]);
    return { symbol: sym, usd: (Number(inFund) / 1e18) * (Number(price) / 1e18) };
  }));
  const fundTotal = held.reduce((n, h) => n + h.usd, 0) || 1;
  const weights = held.map((h) => ({ symbol: h.symbol, pct: (h.usd / fundTotal) * 100 }));
  const mintedNotional = rows.reduce((n, r) => n + Number(r.balance) * Number(r.price), 0);
  const actTxs = (p.txs || []).filter((t) => t.type === 'stocks minted' || t.type === 'etf subscribe');

  const [nav, sharePrice, supply, shares] = await Promise.all([
    pub.readContract({ address: ETF, abi: abi.etf, functionName: 'nav' }).catch(() => 0n),
    pub.readContract({ address: ETF, abi: abi.etf, functionName: 'sharePrice' }).catch(() => 0n),
    pub.readContract({ address: ETF, abi: abi.etf, functionName: 'totalSupply' }).catch(() => 0n),
    pub.readContract({ address: ETF, abi: abi.etf, functionName: 'balanceOf', args: [p.lab.address] }).catch(() => 0n),
  ]);
  return {
    fund: ETF,
    stocks: rows,
    quiz: await quizState(p),
    analytics: { mintedNotional, weights, fundTotal },
    txs: actTxs,
    etf: {
      nav: (Number(nav) / 1e18).toFixed(2),
      sharePrice: (Number(sharePrice) / 1e18).toFixed(4),
      supply: (Number(supply) / 1e18).toFixed(2),
      shares: (Number(shares) / 1e18).toFixed(2),
    },
  };
}

const QUIZ_KEY = () => JSON.parse(fs.readFileSync(path.resolve('data/act6-questions.json'), 'utf8'));

export async function quizState(p) {
  const qs = QUIZ_KEY();
  const picked = await Promise.all(qs.map((q) =>
    pub.readContract({ address: QUIZ, abi: abi.quiz, functionName: 'answerFor', args: [p.lab.address, q.id] }).catch(() => 0)));
  return scoreFrom(qs, picked);
}

export const CARD_PRESETS = () => JSON.parse(fs.readFileSync(path.resolve('data/cards.json'), 'utf8'));

export async function readCard(id) {
  const c = await pub.readContract({ address: CARDS, abi: abi.cards, functionName: 'card', args: [BigInt(id)] });
  // viem decodes the tuple into a named object, not positional slots
  return {
    name: c.name, kind: c.kind, stage: c.stage, evolvesFrom: c.evolvesFrom,
    hp: Number(c.hp), typeName: c.typeName, power: c.power, powerText: c.powerText,
    attack: c.attack, attackText: c.attackText, damage: Number(c.damage),
    weakness: c.weakness, resistance: c.resistance, retreat: Number(c.retreat),
    flavour: c.flavour, illustrator: c.illustrator,
    number: Number(c.number), total: Number(c.total),
  };
}

export async function mintCard(p, card) {
  const c = cardForChain(card);
  const h = await sendAs(p, CARDS, 'cards', 'mint', [c], 4000000n);
  const rc = await wait(h);
  if (rc.status !== 'success') throw new Error('card mint reverted');
  const id = Number(await pub.readContract({ address: CARDS, abi: abi.cards, functionName: 'total' }));
  p.txs.push({ type: 'card minted', hash: h, detail: `${c.name} · #${id}`, at: Date.now(), block: Number(rc.blockNumber), status: rc.status });
  save();
  return { id, hash: h };
}

// "don't trust, verify": read the player's recorded choice from the contract
// with a plain eth_call. Nothing here consults the server's own bookkeeping.
export async function quizOnchain(p, qid) {
  const id = Math.max(0, Math.min(31, Number(qid) || 0));
  const raw = await pub.readContract({
    address: QUIZ, abi: abi.quiz, functionName: 'answerFor', args: [p.lab.address, id],
  });
  return {
    qid: id,
    stored: Number(raw) === 0 ? null : Number(raw) - 1,
    contract: QUIZ,
    who: p.lab.address,
    block: Number(await pub.getBlockNumber()),
    explorer: EXPLORER,
  };
}

export async function act6Answer(p, id, choice) {
  const qs = QUIZ_KEY();
  const q = qs.find((x) => x.id === Number(id));
  if (!q) throw new Error('unknown question');
  // relayed variant of the browser-signed path, kept for scripts and tests
  const h = await sendAs(p, QUIZ, 'quiz', 'submit', [Number(id), Number(choice)], 350000n);
  const rc = await wait(h);
  if (rc.status !== 'success') throw new Error('answer reverted');
  return { ok: true, hash: h };
}

export async function setMarketPrice(symbol, usd) {
  const s = STOCKS[symbol];
  if (!s) throw new Error('unknown ticker');
  if (!Number.isFinite(usd) || usd <= 0) throw new Error('bad price');
  const h = await sendRelayer(s.feed, abi.aggregator, 'setPrice', [BigInt(Math.round(usd * 1e8))]);
  await wait(h);
  feed('market', `${symbol} marked at $${usd}`);
  return h;
}

export async function act6Mint(p, symbol, amount) {
  const syms = symbol ? [symbol] : Object.keys(STOCKS);
  for (const sym of syms) if (!STOCKS[sym]) throw new Error('unknown ticker');
  const each = units(amount);
  const hashes = [];
  for (const sym of syms) {
    const h = await sendRelayer(STOCKS[sym].token, abi.token, 'transfer', [p.lab.address, each], 120000n);
    hashes.push(h);
  }
  const tx = {
    type: symbol ? `minted ${amount} ${symbol}` : `minted ${amount} of each`,
    hash: hashes[0],
    detail: symbol ? `${amount} ${symbol}` : `${amount} of each`,
    at: Date.now(),
    status: 'pending',
  };
  p.txs.push(tx);
  save();
  return settleLater(p, tx);
}

export async function act6Subscribe(p, amount) {
  const each = units(amount);
  const symbols = Object.keys(STOCKS);
  const shares = [];
  for (const sym of symbols) {
    const h = await sendAs(p, STOCKS[sym].token, 'token', 'approve', [ETF, 2n ** 255n], 220000n);
    shares.push(h);
  }
  await Promise.all(shares.map((h) => wait(h).catch(() => null)));
  const h = await sendAs(p, ETF, 'etf', 'subscribe', [each], 1500000n);
  const tx = { type: 'etf subscribe', hash: h, detail: `${amount} of each`, to: ETF, at: Date.now(), status: 'pending' };
  p.txs.push(tx);
  save();
  return settleLater(p, tx);
}

// ---------------------------------------------------------------- silex
// A self-serve sandbox: the client presses start and gets a funded wallet,
// because asking a stranger to install a wallet is how you lose the demo.

export const VIB = process.env.VIB_ADDRESS;
export const USDL = process.env.USDL_ADDRESS;
export const VIB_POOL = process.env.VIB_POOL;
export const LENDING = process.env.LENDING;

// Arbitrum rejects estimated limits for simple calls with "intrinsic gas too
// low", so every send carries a floor when one is configured.
const GAS_FLOOR = BigInt(process.env.GAS_FLOOR || '0');

// Two sends from the same wallet in the same tick can pick the same nonce, and
// the second is rejected with "nonce lower than the current nonce". Chain them.
const sendQueues = new Map();

function sendAs(p, address, abiName, functionName, args, gas) {
  const key = p.lab.address.toLowerCase();
  const prev = sendQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => {
    const { client } = walletFor(p.lab.pk);
    const limit = gas || (GAS_FLOOR > 0n ? GAS_FLOOR : undefined);
    return client.writeContract({ address, abi: abi[abiName], functionName, args, ...(limit ? { gas: limit } : {}) });
  });
  sendQueues.set(key, next.catch(() => {}));
  return next;
}

// Under load the request path must not wait for a block. Broadcast, record the
// hash as pending, and let the confirmation land in the background. The client
// polls state every few seconds, so the UI catches up on its own.

const confirmQueue = [];
let confirming = 0;

function settleLater(p, tx) {
  const run = async () => {
    try {
      const rc = await wait(tx.hash);
      tx.status = rc.status === 'success' ? 'success' : 'failed';
      tx.block = Number(rc.blockNumber);
      save();
    } catch (e) {
      tx.status = 'unknown';
      save();
    }
  };
  confirmQueue.push(run);
  pumpConfirm();
  return tx.hash;
}

function pumpConfirm() {
  while (confirming < 24 && confirmQueue.length) {
    confirming += 1;
    const job = confirmQueue.shift();
    job().catch(() => {}).finally(() => {
      confirming -= 1;
      pumpConfirm();
    });
  }
}

async function createGuest(opts = {}) {
  const pk = generatePrivateKey();
  const account = privateKeyToAccount(pk);
  const a = account.address.toLowerCase();
  const p = {
    address: a,
    handle: 'guest-' + a.slice(2, 6),
    lab: { pk, address: account.address },
    txs: [],
    guest: true,
    joinedAt: Date.now(),
  };
  S.players.set(a, p);
  save();

  // the client must not get a wallet it cannot use, so wait for the funds
  const [hEth, hVib, hUsdl] = await Promise.all([
    fundEth(account.address, BigInt(process.env.GUEST_FUND_WEI || process.env.LAB_FUND_WEI || '2000000000000')),
    sendRelayer(VIB, abi.token, 'transfer', [account.address, 100n * E18]),
    sendRelayer(USDL, abi.token, 'transfer', [account.address, 100n * E18]),
  ]);
  // warming the pool does not need the receipts: the wallet is checked for a
  // balance when it is handed out, which is where the wait belongs
  if (opts.await !== false) {
    // Cloudflare cuts a response at 100 seconds, so never wait longer than that
    // for three receipts. If the funding is slow the wallet still works; the
    // balance shows up on the client's next poll.
    const funded = Promise.all([wait(hEth), wait(hVib), wait(hUsdl)]).then(() => true).catch(() => false);
    await Promise.race([funded, new Promise((r) => setTimeout(() => r(false), 45000))]);
  }

  // the public RPC load balances between backends, and a fresh read can land
  // on one that has not seen the transfer yet. Do not hand out a wallet that
  // reads zero to the first paint.
  for (let i = 0; i < 6; i++) {
    const bal = await pub.readContract({ address: VIB, abi: abi.token, functionName: 'balanceOf', args: [account.address] });
    if (bal > 0n) break;
    await new Promise((r) => setTimeout(r, 1000));
  }

  if (opts.await !== false) {
    const created = await pub.waitForTransactionReceipt({ hash: hVib });
    p.txs.push({
      type: 'wallet created',
      hash: hVib,
      detail: '100 CAB, 100 USDL',
      at: Date.now(),
      block: Number(created.blockNumber),
      status: created.status,
    });
    save();
    await refresh(p);
  } else {
    p.txs.push({ type: 'wallet created', hash: hVib, detail: '100 CAB, 100 USDL', at: Date.now(), status: 'pending' });
    p.readyHash = hVib;
    save();
  }
  return p;
}

export async function vibState(p) {
  const [vibRaw, usdlRaw, grams, owed, price, eth, gasPrice] = await Promise.all([
    pub.readContract({ address: VIB, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }),
    pub.readContract({ address: USDL, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }),
    pub.readContract({ address: LENDING, abi: abi.lending, functionName: 'collateral', args: [p.lab.address] }).catch(() => 0n),
    pub.readContract({ address: LENDING, abi: abi.lending, functionName: 'debt', args: [p.lab.address] }).catch(() => 0n),
    pub.readContract({ address: LENDING, abi: abi.lending, functionName: 'pricePerGram' }).catch(() => 0n),
    pub.getBalance({ address: p.lab.address }),
    pub.getGasPrice(),
  ]);
  // The public RPC load balances between backends, and a fresh read can land on
  // one that has not seen a transfer yet. Never tell a client its balance is
  // zero when it had funds a moment ago; re-read, then hold the last good value.
  const settle = async (current, lastStr, reader) => {
    const last = lastStr ? BigInt(lastStr) : 0n;
    if (current > 0n || last === 0n) return current;
    await new Promise((r) => setTimeout(r, 350));
    const again = await reader().catch(() => 0n);
    return again > 0n ? again : last;
  };
  const vib = await settle(vibRaw, p.lastVib, () =>
    pub.readContract({ address: VIB, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }));
  const usdl = await settle(usdlRaw, p.lastUsdl, () =>
    pub.readContract({ address: USDL, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }));
  // keep these serialisable: the state file is JSON and BigInt breaks it
  p.lastVib = vib.toString();
  p.lastUsdl = usdl.toString();

  // a wallet created before the funding size went up, or one that has spent
  // its gas on approvals, cannot pay the next transaction. Top it up quietly.
  if (eth < 100000000000000n && Date.now() - (p.lastTopUp || 0) > 60000) {
    p.lastTopUp = Date.now();
    fundEth(p.lab.address, 500000000000000n - eth).catch(() => {});
  }

  const external = await externalTxs(p);
  const allTxs = [...(p.txs || []), ...external].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 20);

  return {
    address: p.lab.address,
    handle: p.handle,
    vib: vib.toString(),
    usdl: usdl.toString(),
    collateral: grams.toString(),
    debt: owed.toString(),
    price: price.toString(),
    eth: eth.toString(),
    gasPrice: gasPrice.toString(),
    ltv: Number(grams) > 0 ? (Number(owed) * 100) / ((Number(grams) * Number(price)) / 1e18 || 1) : 0,
    value: ((Number(grams) * Number(price)) / 1e18).toString(),
    maxBorrow: Math.max(0, (Number(grams) * Number(price) * 0.6) / 1e18 - Number(owed)).toString(),
    tokens: { vib: VIB, usdl: USDL, pool: VIB_POOL, lending: LENDING, punks: PUNKS, quiz: QUIZ, factory: TOKENS, cards: CARDS },
    explorer: EXPLORER,
    txs: allTxs,
  };
}

export async function vibTransfer(p, to, amount, tag) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(to)) throw new Error('bad address');
  if (to.toLowerCase() === p.lab.address.toLowerCase()) throw new Error('that is your own wallet');
  const h = await sendAs(p, VIB, 'token', 'transfer', [to, amount]);
  const tx = { type: 'transfer', tag: tag || null, hash: h, detail: `${Number(amount) / 1e18} CAB`, to, at: Date.now(), status: 'pending' };
  p.txs.push(tx);
  save();
  return settleLater(p, tx);
}

export async function vibDeposit(p, amount) {
  const approve = await sendAs(p, VIB, 'token', 'approve', [LENDING, amount]);
  await wait(approve).catch(() => {}); // the deposit needs the allowance mined
  const h = await sendAs(p, LENDING, 'lending', 'deposit', [amount], 200000n);
  const tx = { type: 'deposit', hash: h, detail: `${Number(amount) / 1e18} CAB`, to: LENDING, at: Date.now(), status: 'pending' };
  p.txs.push(tx);
  save();
  return settleLater(p, tx);
}

// -------------------------------------------------------------------- dex
export const DEX_POOLS = [
  { key: 'vib', name: 'CAB / USDL', address: VIB_POOL, tradable: true },
  { key: 'a', name: 'LAB / SWISS A', address: POOL_A },
  { key: 'b', name: 'LAB / SWISS B', address: POOL_B },
];

async function poolInfo(def) {
  const [t0, t1, r0, r1] = await Promise.all([
    pub.readContract({ address: def.address, abi: abi.poolSwap, functionName: 'token0' }),
    pub.readContract({ address: def.address, abi: abi.poolSwap, functionName: 'token1' }),
    pub.readContract({ address: def.address, abi: abi.poolSwap, functionName: 'reserve0' }),
    pub.readContract({ address: def.address, abi: abi.poolSwap, functionName: 'reserve1' }),
  ]);
  const [s0, s1] = await Promise.all([
    pub.readContract({ address: t0, abi: abi.token, functionName: 'symbol' }).catch(() => '?'),
    pub.readContract({ address: t1, abi: abi.token, functionName: 'symbol' }).catch(() => '?'),
  ]);
  return {
    key: def.key,
    name: def.name,
    address: def.address,
    tradable: Boolean(def.tradable),
    token0: t0,
    token1: t1,
    symbol0: s0,
    symbol1: s1,
    reserve0: r0.toString(),
    reserve1: r1.toString(),
    price: Number(r1) / Number(r0 || 1),
  };
}

export async function dexState(p) {
  const pools = await Promise.all(DEX_POOLS.map(poolInfo));
  const [vib, usdl, lp] = await Promise.all([
    pub.readContract({ address: VIB, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }),
    pub.readContract({ address: USDL, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }),
    pub.readContract({ address: VIB_POOL, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }).catch(() => 0n),
  ]);
  const swaps = (p.txs || []).filter((t) => t.type === 'swap');
  return {
    pools,
    balances: { vib: vib.toString(), usdl: usdl.toString(), lp: lp.toString() },
    stats: {
      fee: 0.3,
      volume: swaps.reduce((n, t) => n + Number(t.volume || 0), 0),
      swaps: swaps.length,
    },
  };
}

export async function dexQuote(poolAddress, tokenIn, amountIn) {
  const [t0, r0, r1] = await Promise.all([
    pub.readContract({ address: poolAddress, abi: abi.poolSwap, functionName: 'token0' }),
    pub.readContract({ address: poolAddress, abi: abi.poolSwap, functionName: 'reserve0' }),
    pub.readContract({ address: poolAddress, abi: abi.poolSwap, functionName: 'reserve1' }),
  ]);
  const is0 = tokenIn.toLowerCase() === t0.toLowerCase();
  const reserveIn = is0 ? r0 : r1;
  const reserveOut = is0 ? r1 : r0;
  const out = await pub.readContract({
    address: poolAddress, abi: abi.poolSwap, functionName: 'getAmountOut',
    args: [amountIn, reserveIn, reserveOut],
  });
  const mid = (amountIn * reserveOut) / (reserveIn || 1n);
  const impact = mid > 0n ? (1 - Number(out) / Number(mid)) * 100 : 0;
  return {
    amountOut: out.toString(),
    impact,
    mid: mid.toString(),
    reserveIn: reserveIn.toString(),
    reserveOut: reserveOut.toString(),
  };
}

export async function dexSwap(p, poolAddress, tokenIn, amountIn, minOut) {
  const addr = p.lab.address;
  const allowance = await pub.readContract({
    address: tokenIn, abi: abi.token, functionName: 'allowance', args: [addr, poolAddress],
  });
  if (allowance < amountIn) {
    // one-time permission; every swap after this is a single transaction
    const a = await sendAs(p, tokenIn, 'token', 'approve', [poolAddress, 2n ** 255n], 220000n);
    await wait(a);
  }
  // quote first: the ledger should say which token went in, which came out,
  // and how much of each, not just "2 in"
  let amountOut = 0n;
  try {
    const [t0, t1, r0, r1] = await Promise.all([
      pub.readContract({ address: poolAddress, abi: abi.pool, functionName: 'token0' }),
      pub.readContract({ address: poolAddress, abi: abi.pool, functionName: 'token1' }),
      pub.readContract({ address: poolAddress, abi: abi.pool, functionName: 'reserve0' }),
      pub.readContract({ address: poolAddress, abi: abi.pool, functionName: 'reserve1' }),
    ]);
    const inIsZero = t0.toLowerCase() === tokenIn.toLowerCase();
    amountOut = await pub.readContract({
      address: poolAddress,
      abi: abi.pool,
      functionName: 'getAmountOut',
      args: [amountIn, inIsZero ? r0 : r1, inIsZero ? r1 : r0],
    });
  } catch (e) { /* the row still records the input side */ }

  const tokenOut = tokenIn.toLowerCase() === VIB.toLowerCase() ? USDL : VIB;
  const symIn = tokenIn.toLowerCase() === VIB.toLowerCase() ? 'CAB' : 'USDL';
  const symOut = symIn === 'CAB' ? 'USDL' : 'CAB';

  // The UI quotes, then the approve has to mine, then the swap is broadcast.
  // By then the pool may have moved, so a minOut taken from the old quote
  // reverts on a busy room. When the caller passes zero, re-quote now and keep
  // a small margin instead of trusting a stale number.
  let guard = minOut;
  if (guard === 0n && amountOut > 0n) guard = (amountOut * 985n) / 1000n;

  const h = await sendAs(p, poolAddress, 'poolSwap', 'swap', [tokenIn, amountIn, guard], 320000n);
  const tx = {
    type: 'swap',
    hash: h,
    detail: `${(Number(amountIn) / 1e18).toFixed(2)} ${symIn} → ${(Number(amountOut) / 1e18).toFixed(2)} ${symOut}`,
    amountIn: (Number(amountIn) / 1e18).toFixed(2),
    amountOut: (Number(amountOut) / 1e18).toFixed(2),
    symIn,
    symOut,
    tokenOut,
    to: poolAddress,
    volume: (Number(amountIn) / 1e18).toFixed(2),
    at: Date.now(),
    status: 'pending',
  };
  p.txs.push(tx);
  save();
  return settleLater(p, tx);
}

export async function vibWithdraw(p, amount) {
  const h = await sendAs(p, LENDING, 'lending', 'withdraw', [amount], 200000n);
  const rc = await wait(h);
  p.txs.push({ type: 'withdraw', hash: h, detail: `${Number(amount) / 1e18} CAB`, to: LENDING, at: Date.now(), block: Number(rc.blockNumber), status: rc.status });
  save();
  return h;
}

export async function vibBorrow(p, amount) {
  const h = await sendAs(p, LENDING, 'lending', 'borrow', [amount]);
  const tx = { type: 'borrow', hash: h, detail: `${Number(amount) / 1e18} USDL`, to: LENDING, at: Date.now(), status: 'pending' };
  p.txs.push(tx);
  save();
  return settleLater(p, tx);
}

export async function vibRepay(p, amount) {
  const approve = await sendAs(p, USDL, 'token', 'approve', [LENDING, amount]);
  const h = await sendAs(p, LENDING, 'lending', 'repay', [amount], 200000n);
  await Promise.all([wait(approve), wait(h)]);
  const rc = await wait(h);
  p.txs.push({ type: 'repay', hash: h, detail: `${Number(amount) / 1e18} USDL`, to: LENDING, at: Date.now(), block: Number(rc.blockNumber), status: rc.status });
  save();

  // "repay all" closes the position: once the debt is zero the collateral is
  // released in the same action, otherwise the student is left with value
  // sitting in a contract they were told they had finished with
  const debt = await pub.readContract({ address: LENDING, abi: abi.lending, functionName: 'debt', args: [p.lab.address] }).catch(() => 0n);
  const coll = await pub.readContract({ address: LENDING, abi: abi.lending, functionName: 'collateral', args: [p.lab.address] }).catch(() => 0n);
  if (debt === 0n && coll > 0n) {
    const w = await sendAs(p, LENDING, 'lending', 'withdraw', [coll], 200000n);
    const wrc = await wait(w).catch(() => null);
    p.txs.push({
      type: 'withdraw all',
      hash: w,
      detail: `${(Number(coll) / 1e18).toFixed(4).replace(/\.?0+$/, '')} CAB`,
      to: LENDING,
      at: Date.now(),
      block: wrc ? Number(wrc.blockNumber) : undefined,
      status: wrc ? wrc.status : 'pending',
    });
    save();
    return w;
  }
  return h;
}

export async function vibLiquidate(p, user) {
  const h = await sendAs(p, LENDING, 'lending', 'liquidate', [user]);
  p.txs.push({ type: 'liquidate', hash: h, detail: 'position closed', to: user, at: Date.now() });
  save();
  await wait(h);
  return h;
}

export async function refresh(p) {
  const [l, s] = await Promise.all([
    pub.readContract({ address: LAB, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }),
    pub.readContract({ address: SWISS, abi: abi.token, functionName: 'balanceOf', args: [p.lab.address] }),
  ]);
  p.labBal = l.toString();
  p.swissBal = s.toString();
  return p;
}

// ------------------------------------------------------------------- factory

export async function createToken(p, name, symbol, supply) {
  if (p.token) throw new Error('you already made a token');
  const clean = (s, n) => String(s || '').trim().slice(0, n);
  const nm = clean(name, 32);
  const sy = clean(symbol, 8).toUpperCase();
  if (nm.length < 2 || sy.length < 2) throw new Error('name and symbol required');
  const w = walletFor(p.lab.pk).client;
  const before = await pub.readContract({ address: TOKENS, abi: abi.factory, functionName: 'count' });
  const hash = await w.writeContract({
    address: TOKENS, abi: abi.factory, functionName: 'createToken',
    args: [nm, sy, BigInt(supply) * E18],
  });
  await wait(hash);
  const addr = await pub.readContract({ address: TOKENS, abi: abi.factory, functionName: 'tokens', args: [before] });
  p.token = { address: addr, name: nm, symbol: sy };
  recordTx(p, 'token', hash, sy);
  feed('token', `${p.handle} deployed ${sy}`);
  save();
  return p.token;
}

export async function mintPunk(p) {
  if (p.punk) throw new Error('you already have a punk');
  const before = await pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'minted' });
  const hash = await sendRelayer(PUNKS, abi.punks, 'mint', [p.lab.address]);
  await wait(hash);
  p.punk = { id: Number(before) + 1 };
  recordTx(p, 'punk', hash, `#${p.punk.id}`);
  feed('punk', `${p.handle} minted punk #${p.punk.id}`);
  save();
  return p.punk;
}

// -------------------------------------------------------------------- trivia

export function currentQuestion(at = now()) {
  if (S.phase !== 'TRIVIA' || !S.trivia.startedAt) return -1;
  const i = Math.floor((at - S.trivia.startedAt) / QUESTION_MS);
  return i < 0 ? 0 : i >= S.trivia.n ? -1 : i;
}

export function optionOrder(address, q) {
  const n = questions[q].options.length;
  const rand = mulberry32(parseInt(crypto.createHash('sha256').update(`${address}:${q}`).digest('hex').slice(0, 8), 16));
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function playerQuestion(address, q) {
  if (q < 0) return null;
  const item = questions[q];
  return { index: q, total: questions.length, text: item.q, options: optionOrder(address, q).map((i) => item.options[i]) };
}

export function answer(address, q, choice) {
  const p = playerAt(address);
  if (!p) throw new Error('not registered');
  if (S.phase !== 'TRIVIA') throw new Error('trivia closed');
  if (q !== currentQuestion()) throw new Error('wrong question');
  if (p.answers[q]) throw new Error('already answered');
  const start = S.trivia.startedAt + q * QUESTION_MS;
  if (now() > start + QUESTION_MS + 1500) throw new Error('too late');
  const shown = optionOrder(p.address, q)[choice];
  const ok = questions[q].answer === shown;
  const dt = Math.max(0, now() - start);
  p.answers[q] = { ok, at: now(), shown: choice };
  p.score += ok ? 1000 + Math.max(0, 600 - Math.floor(dt / 10)) : 0;
  save();
  return { ok, score: p.score };
}

export function ranking() {
  return [...S.players.values()]
    .filter((p) => Object.keys(p.answers).length > 0)
    .sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------ exchange

export async function poolState(addr) {
  const [r0, r1, t0, t1, supply] = await Promise.all([
    pub.readContract({ address: addr, abi: abi.pool, functionName: 'reserve0' }),
    pub.readContract({ address: addr, abi: abi.pool, functionName: 'reserve1' }),
    pub.readContract({ address: addr, abi: abi.pool, functionName: 'token0' }),
    pub.readContract({ address: addr, abi: abi.pool, functionName: 'token1' }),
    pub.readContract({ address: addr, abi: abi.pool, functionName: 'totalSupply' }),
  ]);
  const price = r0 === 0n ? 0 : Number((r1 * E18) / r0) / 1e18;
  return { address: addr, reserve0: r0.toString(), reserve1: r1.toString(), token0: t0, token1: t1, price, supply: supply.toString() };
}

export async function refreshChain() {
  try {
    const [a, b] = await Promise.all([poolState(POOL_A), poolState(POOL_B)]);
    S.pools = { A: a, B: b };
    const [goal, raised, backers, funded] = await Promise.all([
      pub.readContract({ address: GASFUND, abi: abi.gas, functionName: 'goal' }),
      pub.readContract({ address: GASFUND, abi: abi.gas, functionName: 'raised' }),
      pub.readContract({ address: GASFUND, abi: abi.gas, functionName: 'backers' }),
      pub.readContract({ address: GASFUND, abi: abi.gas, functionName: 'funded' }),
    ]);
    S.gas = { goal: goal.toString(), raised: raised.toString(), backers: Number(backers), funded };
  } catch (e) {
    S.lastError = String(e?.shortMessage || e?.message);
  }
}

export async function contribute(p) {
  if (p.cardId) throw new Error('you already backed the pot');
  const w = walletFor(p.lab.pk).client;
  const hash = await w.writeContract({
    address: GASFUND, abi: abi.gas, functionName: 'contribute', args: [], value: GAS_AMOUNT,
  });
  await wait(hash);
  const backers = await pub.readContract({ address: GASFUND, abi: abi.gas, functionName: 'backers' });
  p.cardId = Number(backers);
  recordTx(p, 'gas', hash, `backer #${p.cardId}`);
  await refresh(p);
  save();
  return { cardId: p.cardId, hash };
}

export async function quote(poolAddr, tokenIn, amountIn) {
  const ps = await poolState(poolAddr);
  const zeroForOne = tokenIn.toLowerCase() === ps.token0.toLowerCase();
  const rIn = BigInt(zeroForOne ? ps.reserve0 : ps.reserve1);
  const rOut = BigInt(zeroForOne ? ps.reserve1 : ps.reserve0);
  const out = await pub.readContract({
    address: poolAddr, abi: abi.pool, functionName: 'getAmountOut', args: [amountIn, rIn, rOut],
  }).catch(() => null);
  const denominated = out === null ? 0 : out;
  const impact = rIn === 0n ? 0 : Number((amountIn * 10_000n) / rIn) / 100;
  return { amountOut: denominated.toString(), priceImpact: impact, reserveIn: rIn.toString(), reserveOut: rOut.toString() };
}

export async function swap(p, poolAddr, tokenIn, amountIn) {
  const w = walletFor(p.lab.pk).client;
  // the pool pulls the input token, so it needs a one-time allowance
  const allowed = await pub.readContract({
    address: tokenIn, abi: abi.token, functionName: 'allowance', args: [p.lab.address, poolAddr],
  });
  if (allowed < amountIn) {
    await wait(await w.writeContract({
      address: tokenIn, abi: abi.token, functionName: 'approve', args: [poolAddr, 2n ** 256n - 1n],
    }));
  }
  const hash = await w.writeContract({
    address: poolAddr, abi: abi.pool, functionName: 'swap', args: [tokenIn, amountIn, 0n],
  });
  await wait(hash);
  p.trades += 1;
  recordTx(p, 'swap', hash, `${tokenIn === LAB ? 'LAB' : 'SWISS'} in`);
  await refresh(p);
  save();
  return { hash, balances: { lab: p.labBal, swiss: p.swissBal } };
}

export async function addLiquidity(p, poolAddr, amount0, amount1) {
  const w = walletFor(p.lab.pk).client;
  const ps = await poolState(poolAddr);
  await w.writeContract({ address: ps.token0, abi: abi.token, functionName: 'approve', args: [poolAddr, amount0] });
  await w.writeContract({ address: ps.token1, abi: abi.token, functionName: 'approve', args: [poolAddr, amount1] });
  const hash = await w.writeContract({
    address: poolAddr, abi: abi.pool, functionName: 'addLiquidity', args: [amount0, amount1],
  });
  await wait(hash);
  recordTx(p, 'liquidity', hash, 'pool deposit');
  await refresh(p);
  save();
  return { hash };
}

export async function createPool(p, salt) {
  if (p.pool) throw new Error('you already created a pool');
  const w = walletFor(p.lab.pk).client;
  const hash = await w.writeContract({
    address: POOLS, abi: abi.pools, functionName: 'createPool',
    args: [p.token.address, LAB, `0x${salt}`],
  });
  await wait(hash);
  const count = await pub.readContract({ address: POOLS, abi: abi.pools, functionName: 'count' });
  const addr = await pub.readContract({ address: POOLS, abi: abi.pools, functionName: 'allPools', args: [count - 1n] });
  p.pool = addr;
  recordTx(p, 'pool', hash, 'new market');
  feed('pool', `${p.handle} opened a market`);
  save();
  return { address: addr, hash };
}

// -------------------------------------------------------------------- phases

const ORDER = ['LOBBY', 'GAS', 'FACTORY', 'TRIVIA', 'EXCHANGE', 'CEREMONY', 'END'];

export function setPhase(next) {
  if (!ORDER.includes(next)) throw new Error('bad phase');
  S.phase = next;
  S.phaseAt = now();
  if (next === 'TRIVIA') {
    S.trivia.startedAt = now();
    for (const p of S.players.values()) {
      p.answers = {};
      p.score = 0;
    }
  }
  if (next === 'CEREMONY') {
    S.winners.trivia = ranking()[0]?.address || null;
    const traders = [...S.players.values()].sort((a, b) => cmpBal(b, a));
    S.winners.trader = traders[0]?.address || null;
    const punkers = [...S.players.values()].filter((p) => p.punk);
    S.winners.punk = punkers[Math.floor(Math.random() * Math.max(punkers.length, 1))]?.address || null;
  }
  save();
  bus.emit('phase', next);
  return S.phase;
}

// --------------------------------------------------------------------- views

function cmpBal(x, y) {
  const a = BigInt(x.labBal || '0');
  const b = BigInt(y.labBal || '0');
  return a < b ? -1 : a > b ? 1 : 0;
}

export function standings(limit = 12) {
  return [...S.players.values()]
    .sort((a, b) => cmpBal(b, a))
    .slice(0, limit)
    .map((p, i) => ({ rank: i + 1, handle: p.handle, lab: p.labBal, swiss: p.swissBal, trades: p.trades }));
}

export function publicState() {
  const at = now();
  return {
    phase: S.phase,
    serverTime: at,
    phaseAt: S.phaseAt,
    counts: {
      players: S.players.size,
      tokens: [...S.players.values()].filter((p) => p.token).length,
      punks: [...S.players.values()].filter((p) => p.punk).length,
      trades: [...S.players.values()].reduce((n, p) => n + p.trades, 0),
    },
    trivia: { startedAt: S.trivia.startedAt, qMs: QUESTION_MS, index: currentQuestion(at), n: S.trivia.n },
    pools: S.pools,
    gas: S.gas,
    standings: standings(),
    winners: S.winners,
    admin: S.admin,
    feed: S.feed.slice(0, 10),
    lastError: S.lastError,
  };
}

export function playerState(address) {
  const p = playerAt(address);
  const base = publicState();
  if (!p) return { ...base, me: null };
  const q = currentQuestion();
  // a claim that never finished must not lock the wallet forever
  if (p.claiming && p.claimingAt && Date.now() - p.claimingAt > 5 * 60 * 1000) {
    p.claiming = false;
    save();
  }
  return {
    ...base,
    me: {
      address: p.address,
      handle: p.handle,
      labWallet: p.lab.address,
      ready: p.ready,
      funded: Boolean(p.faucetAt),
      claiming: Boolean(p.claiming),
      token: p.token,
      punk: p.punk,
      pool: p.pool,
      lab: p.labBal,
      swiss: p.swissBal,
      trades: p.trades,
      cardId: p.cardId || null,
      txs: (p.txs || []).slice().reverse().slice(0, 8),
      score: p.score,
      answered: p.answers[q] ? p.answers[q].shown : null,
      question: playerQuestion(p.address, q),
    },
  };
}

export { questions };
