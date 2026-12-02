import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { verifyMessage } from 'viem';
import { renderCard } from './cardart.mjs';
import * as S from './session.mjs';
import { parseEther } from 'viem';
import { CHAIN_ID, LAB, SWISS, PUNKS, TOKENS, POOLS, POOL_A, POOL_B, GASFUND, QUIZ, CARDS, pub, abi, sendRelayer } from './chain.mjs';

const PORT = Number(process.env.PORT || 3000);
const ADMIN = process.env.ADMIN_TOKEN || 'change-me';
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN || '';
const SECURE = process.env.SECURE_COOKIE === '1';
const PUBLIC = path.resolve('public');
const E18 = 10n ** 18n;

const sessions = new Map();
const challenges = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.json': 'application/json; charset=utf-8', '.ico': 'image/x-icon',
};

const send = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const fail = (res, code, msg) => send(res, code, { error: String(msg) });

function body(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 64_000) reject(new Error('too large')); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}

function cookies(req) {
  const out = {};
  for (const p of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = p.trim().split('=');
    if (k) out[k] = decodeURIComponent(v.join('='));
  }
  return out;
}

function login(res, address) {
  const token = crypto.randomBytes(18).toString('hex');
  sessions.set(token, address.toLowerCase());
  const attrs = [`sid=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=43200'];
  if (COOKIE_DOMAIN) attrs.push(`Domain=${COOKIE_DOMAIN}`);
  if (SECURE) attrs.push('Secure');
  res.setHeader('set-cookie', attrs.join('; '));
}

const me = (req) => sessions.get(cookies(req).sid) || null;

function staticFile(res, file) {
  const full = path.join(PUBLIC, file);
  if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || !fs.statSync(full).isFile()) return false;
  // vendored players and artwork never change mid-session; let the phones keep them
  const immutable = full.includes('/vendor/') || full.includes('/tokens/') || full.includes('/anim/');
  res.writeHead(200, {
    'content-type': MIME[path.extname(full)] || 'application/octet-stream',
    'cache-control': immutable ? 'public, max-age=604800, immutable' : 'no-store',
  });
  fs.createReadStream(full).pipe(res);
  return true;
}

async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;

  if (p === '/api/config') {
    const who = me(req);
    return send(res, 200, {
      chainId: CHAIN_ID, lab: LAB, swiss: SWISS, punks: PUNKS, tokens: TOKENS,
      pools: POOLS, poolA: POOL_A, poolB: POOL_B,
      wcProjectId: process.env.WC_PROJECT_ID || '',
      admin: S.isAdmin(who),
      adminClaimed: S.adminClaimed(),
      signedIn: Boolean(who),
    });
  }

  if (p === '/api/tx/params' && m === 'GET') {
    const address = me(req);
    if (!address) return fail(res, 401, 'start a wallet first');
    const player = S.playerAt(address);
    if (!player) return fail(res, 404, 'unknown wallet');
    try {
      const [nonce, gasPrice] = await Promise.all([
        pub.getTransactionCount({ address: player.lab.address, blockTag: 'pending' }),
        pub.getGasPrice(),
      ]);
      return send(res, 200, {
        chainId: CHAIN_ID,
        to: QUIZ,
        nonce,
        gas: '350000',
        // Sepolia prices gas in single-digit wei, so the tip has to follow the
        // base fee rather than a fixed gwei constant
        maxFeePerGas: (gasPrice * 2n + gasPrice / 2n).toString(),
        maxPriorityFeePerGas: (gasPrice / 2n).toString(),
      });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/tx/send' && m === 'POST') {
    try {
      const { raw } = await body(req);
      if (typeof raw !== 'string' || !/^0x[0-9a-fA-F]+$/.test(raw)) return fail(res, 400, 'bad transaction');
      const hash = await pub.sendRawTransaction({ serializedTransaction: raw });
      return send(res, 200, { ok: true, hash });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/admin/warm' && m === 'POST') {
    const token = req.headers['x-admin-token'];
    const who = me(req);
    const allowed = (process.env.ADMIN_TOKEN && token === process.env.ADMIN_TOKEN) || (who && S.isAdmin(who));
    if (!allowed) return fail(res, 401, 'admin only');
    const b = await body(req).catch(() => ({}));
    // warming takes minutes, so it runs behind the request, not in it
    S.warmPool(Number(b.n) || 40).catch(() => {});
    return send(res, 200, { ok: true, started: true, pool: S.poolSize() });
  }

  if (p === '/api/admin/warm' && m === 'GET') {
    const token = req.headers['x-admin-token'];
    if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) return fail(res, 401, 'admin only');
    return send(res, 200, { pool: S.poolSize() });
  }

  if (p === '/api/admin/market' && m === 'POST') {
    const token = req.headers['x-admin-token'];
    const who = me(req);
    const allowed = (process.env.ADMIN_TOKEN && token === process.env.ADMIN_TOKEN) || (who && S.isAdmin(who));
    if (!allowed) return fail(res, 401, 'admin only');
    try {
      const { symbol, price } = await body(req);
      await S.setMarketPrice(String(symbol), Number(price));
      return send(res, 200, { ok: true });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/cards' && m === 'GET') return send(res, 200, S.CARD_PRESETS());

  if (p === '/api/cards/mint' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'start a wallet first');
    const player = S.playerAt(address);
    if (!player) return fail(res, 404, 'unknown wallet');
    try {
      const b = await body(req);
      const out = await S.mintCard(player, b.card || b);
      return send(res, 200, out);
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // a place for the CI runner on this box to leave output when SSH is down
  if (p === '/api/ops/report') {
    if (m === 'POST') {
      const b = await body(req).catch(() => ({}));
      opsReport = { at: Date.now(), text: String(b.text || '').slice(0, 20000) };
      return send(res, 200, { ok: true });
    }
    if (!opsReport) return send(res, 200, { at: 0, text: 'no report' });
    if (Date.now() - opsReport.at > 10 * 60 * 1000) return send(res, 200, { at: opsReport.at, text: 'expired' });
    return send(res, 200, opsReport);
  }

  if (p === '/api/stats') {
    try { return send(res, 200, await S.sessionStats()); }
    catch (e) { return fail(res, 500, e?.shortMessage || e.message); }
  }

  if (p === '/api/health') return send(res, 200, { ok: true, phase: S.S.phase, players: S.S.players.size });

  if (p === '/api/auth/challenge' && m === 'POST') {
    const { address } = await body(req);
    if (!address) return fail(res, 400, 'address required');
    const nonce = crypto.randomBytes(8).toString('hex');
    const message = `DLT Lab\n\nAddress: ${address}\nNonce: ${nonce}\n\nSigning is free and moves nothing.`;
    challenges.set(String(address).toLowerCase(), message);
    return send(res, 200, { message });
  }

  if (p === '/api/auth/verify' && m === 'POST') {
    const { address, signature } = await body(req);
    const message = challenges.get(String(address).toLowerCase());
    if (!message) return fail(res, 400, 'no challenge');
    let ok = false;
    try { ok = await verifyMessage({ address, message, signature }); } catch { ok = false; }
    if (!ok) return fail(res, 401, 'bad signature');
    challenges.delete(String(address).toLowerCase());
    login(res, address);
    return send(res, 200, { ok: true });
  }

  if (p === '/api/register' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    const { handle } = await body(req);
    try {
      const player = await S.register(address, handle);
      return send(res, 200, { ok: true, handle: player.handle, labWallet: player.lab.address });
    } catch (e) {
      return fail(res, 400, e.message);
    }
  }

  if (p === '/api/state') {
    const address = me(req);
    return send(res, 200, address ? S.playerState(address) : S.publicState());
  }

  // ---- gas fund
  if (p === '/api/fund' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    try {
      const r = await S.contribute(S.playerAt(address));
      await S.refreshChain();
      return send(res, 200, { ok: true, ...r });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/card' && m === 'GET') {
    const id = Number(url.searchParams.get('id'));
    try {
      const uri = await pub.readContract({ address: GASFUND, abi: abi.gas, functionName: 'tokenURI', args: [BigInt(id)] });
      const json = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString());
      const svg = Buffer.from(json.image.split(',')[1], 'base64').toString();
      return send(res, 200, { svg, name: json.name });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/faucet' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    try {
      const who = S.playerAt(address);
      console.log('[faucet] request', address, 'player', Boolean(who));
      const r = await S.claimFaucet(who);
      return send(res, 200, { ok: true, ...r });
    } catch (e) {
      console.error('[faucet] failed', e?.shortMessage || e.message);
      return fail(res, 400, e?.shortMessage || e.message);
    }
  }

  if (p === '/api/wallet' && m === 'GET') {
    const addr = url.searchParams.get('address') || '';
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) return fail(res, 400, 'bad address');
    try {
      const [eth, lab, swiss, punks, block] = await Promise.all([
        pub.getBalance({ address: addr }),
        pub.readContract({ address: LAB, abi: abi.token, functionName: 'balanceOf', args: [addr] }),
        pub.readContract({ address: SWISS, abi: abi.token, functionName: 'balanceOf', args: [addr] }),
        pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'balanceOf', args: [addr] }),
        pub.getBlockNumber(),
      ]);
      return send(res, 200, {
        address: addr,
        block: Number(block),
        eth: eth.toString(),
        lab: lab.toString(),
        swiss: swiss.toString(),
        punks: Number(punks),
      });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // ---- self-serve silex
  if (p === '/api/try/start' && m === 'POST') {
    try {
      const g = await S.startGuest();
      login(res, g.address);
      // a burner key, handed to the browser so the student can sign a transaction.
      // the server keeps its own copy for the relayed actions in the acts.
      return send(res, 200, { ...(await S.vibState(g)), key: g.lab.pk });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p.startsWith('/api/vib/')) {
    const address = me(req);
    if (!address) return fail(res, 401, 'start a wallet first');
    const player = S.playerAt(address);
    if (!player) return fail(res, 404, 'unknown wallet');
    try {
      if (p === '/api/vib/state' && m === 'GET') return send(res, 200, await S.vibState(player));

      if (p === '/api/vib/transfer' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, { ok: true, hash: await S.vibTransfer(player, b.to, parseEther(String(b.amount)), b.tag) });
      }
      if (p === '/api/vib/deposit' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, { ok: true, hash: await S.vibDeposit(player, parseEther(String(b.amount))) });
      }
      if (p === '/api/vib/withdraw' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, { ok: true, hash: await S.vibWithdraw(player, parseEther(String(b.amount))) });
      }
      if (p === '/api/vib/borrow' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, { ok: true, hash: await S.vibBorrow(player, parseEther(String(b.amount))) });
      }
      if (p === '/api/vib/repay' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, { ok: true, hash: await S.vibRepay(player, parseEther(String(b.amount))) });
      }
      if (p === '/api/vib/liquidate' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, { ok: true, hash: await S.vibLiquidate(player, b.user) });
      }
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // ---- dex
  if (p.startsWith('/api/dex/')) {
    const address = me(req);
    if (!address) return fail(res, 401, 'start a wallet first');
    const player = S.playerAt(address);
    if (!player) return fail(res, 404, 'unknown wallet');
    try {
      if (p === '/api/dex/state' && m === 'GET') return send(res, 200, await S.dexState(player));
      if (p === '/api/dex/quote' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, await S.dexQuote(b.pool, b.tokenIn, parseEther(String(b.amount))));
      }
      if (p === '/api/dex/swap' && m === 'POST') {
        const b = await body(req);
        const hash = await S.dexSwap(player, b.pool, b.tokenIn, parseEther(String(b.amount)), BigInt(b.minOut || 0));
        return send(res, 200, { ok: true, hash });
      }
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // ---- act 6
  if (p.startsWith('/api/act6/') || p.startsWith('/api/vib/') || p.startsWith('/api/dex/') || p === '/api/cards/mint') {
    S.noteUser();
  }

  if (p.startsWith('/api/act6/')) {
    if (p === '/api/act6/questions' && m === 'GET') {
      return send(res, 200, JSON.parse(fs.readFileSync(path.resolve('data/act6-questions.json'), 'utf8')));
    }
    const address = me(req);
    if (!address) return fail(res, 401, 'start a wallet first');
    const player = S.playerAt(address);
    if (!player) return fail(res, 404, 'unknown wallet');
    try {
      if (p === '/api/act6/state' && m === 'GET') return send(res, 200, await S.act6State(player));
      if (p === '/api/act6/onchain' && m === 'GET') {
        return send(res, 200, await S.quizOnchain(player, url.searchParams.get('q') || 0));
      }
      if (p === '/api/act6/answer' && m === 'POST') {
        const b = await body(req);
        return send(res, 200, await S.act6Answer(player, b.id, b.choice));
      }
      if (p === '/api/act6/mint' && m === 'POST') {
        const b = await body(req).catch(() => ({}));
        return send(res, 200, { ok: true, hash: await S.act6Mint(player, b.symbol ? String(b.symbol) : null, b.amount ?? 10) });
      }
      if (p === '/api/act6/subscribe' && m === 'POST') {
        const b = await body(req).catch(() => ({}));
        return send(res, 200, { ok: true, hash: await S.act6Subscribe(player, b.amount ?? 1) });
      }
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // ---- factory
  if (p === '/api/factory/token' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    const p0 = S.playerAt(address);
    try {
      const { name, symbol, supply } = await body(req);
      const t = await S.createToken(p0, name, symbol, Number(supply || 1000000));
      return send(res, 200, { ok: true, token: t });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/factory/punk' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    const p0 = S.playerAt(address);
    try {
      const punk = await S.mintPunk(p0);
      return send(res, 200, { ok: true, punk });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // ---- public NFT artefacts, no session needed
  const punkSvg = p.match(/^\/punk\/(\d+)\.svg$/);
  if (punkSvg && m === 'GET') {
    try {
      const id = Number(punkSvg[1]);
      const uri = await pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'tokenURI', args: [BigInt(id)] });
      const json = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString());
      const svg = Buffer.from(json.image.split(',')[1], 'base64').toString();
      res.writeHead(200, { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=60' });
      return res.end(svg);
    } catch (e) { return fail(res, 404, 'no such punk'); }
  }

  const punkJson = p.match(/^\/nft\/(\d+)\.json$/);
  if (punkJson && m === 'GET') {
    try {
      const id = Number(punkJson[1]);
      const uri = await pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'tokenURI', args: [BigInt(id)] });
      const src = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString());
      const origin = `https://${req.headers.host || 'dlt.kameloso.com'}`;
      // by default the image is a URL, which marketplaces and browsers cache well.
      // ?embed=1 returns the contract's own base64 data URI instead, so the token
      // is fully self contained and needs nothing from this server.
      const embed = url.searchParams.get('embed') === '1';
      return send(res, 200, {
        name: src.name || `DLT Lab Punk #${id}`,
        description: 'A punk minted in the DLT Lab on the Sepolia test network. The image is generated by the contract.',
        image: embed && src.image ? src.image : `${origin}/punk/${id}.svg?v=1`,
        external_url: `${origin}/#5`,
        attributes: src.attributes || [],
      });
    } catch (e) { return fail(res, 404, 'no such punk'); }
  }

  if (p === '/api/punk' && m === 'GET') {
    const id = Number(url.searchParams.get('id'));
    try {
      const uri = await pub.readContract({ address: PUNKS, abi: abi.punks, functionName: 'tokenURI', args: [BigInt(id)] });
      const json = JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString());
      const svg = Buffer.from(json.image.split(',')[1], 'base64').toString();
      return send(res, 200, { svg, name: json.name, attributes: json.attributes });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // ---- trivia
  if (p === '/api/answer' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    const { q, choice } = await body(req);
    try { return send(res, 200, S.answer(address, Number(q), Number(choice))); }
    catch (e) { return fail(res, 400, e.message); }
  }

  // ---- exchange
  if (p === '/api/quote' && m === 'GET') {
    const pool = url.searchParams.get('pool');
    const tokenIn = url.searchParams.get('tokenIn');
    const amount = url.searchParams.get('amount') || '0';
    try {
      const amountIn = BigInt(Math.round(Number(amount) * 1e6)) * 10n ** 12n;
      const out = await S.quote(pool, tokenIn, amountIn);
      return send(res, 200, out);
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/swap' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    const { pool, tokenIn, amount } = await body(req);
    try {
      const coin = String(tokenIn).toUpperCase() === 'SWISS' ? SWISS : LAB;
      const amountIn = BigInt(Math.round(Number(amount) * 1e6)) * 10n ** 12n;
      const r = await S.swap(S.playerAt(address), pool, coin, amountIn);
      return send(res, 200, { ok: true, ...r });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/liquidity' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    const { pool, amount0, amount1 } = await body(req);
    try {
      const a0 = BigInt(Math.round(Number(amount0) * 1e6)) * 10n ** 12n;
      const a1 = BigInt(Math.round(Number(amount1) * 1e6)) * 10n ** 12n;
      const r = await S.addLiquidity(S.playerAt(address), pool, a0, a1);
      return send(res, 200, { ok: true, ...r });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  if (p === '/api/pool' && m === 'POST') {
    const address = me(req);
    if (!address) return fail(res, 401, 'not signed in');
    const p0 = S.playerAt(address);
    try {
      const salt = crypto.randomBytes(32).toString('hex').slice(0, 64);
      const r = await S.createPool(p0, salt);
      return send(res, 200, { ok: true, ...r });
    } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
  }

  // ---- admin
  if (p === '/api/admin/claim' && m === 'POST') {
    const who = me(req);
    if (!who) return fail(res, 401, 'connect a wallet first');
    if (!S.claimAdmin(who)) return fail(res, 409, 'a host is already set');
    return send(res, 200, { ok: true, admin: who });
  }

  if (p.startsWith('/api/admin/')) {
    const who = me(req);
    const byToken = req.headers['x-admin-token'] === ADMIN;
    if (!byToken && !S.isAdmin(who)) return fail(res, 401, 'admin only');
    if (p === '/api/admin/withdraw' && m === 'POST') {
      try {
        const hash = await sendRelayer(GASFUND, abi.gas, 'withdraw', []);
        return send(res, 200, { ok: true, hash });
      } catch (e) { return fail(res, 400, e?.shortMessage || e.message); }
    }
    if (p === '/api/admin/phase' && m === 'POST') {
      const { phase } = await body(req);
      try { return send(res, 200, { phase: S.setPhase(phase) }); }
      catch (e) { return fail(res, 400, e.message); }
    }
    return fail(res, 404, 'no such admin route');
  }

  return fail(res, 404, 'no such route');
}

function stream(req, res, url) {
  res.writeHead(200, {
    'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive', 'x-accel-buffering': 'no',
  });
  res.write('retry: 2000\n\n');
  const address = me(req);
  const screen = url.searchParams.has('screen');
  const tick = () => {
    if (res.writableEnded) return;
    const payload = screen || !address ? S.publicState() : S.playerState(address);
    res.write(`event: state\ndata: ${JSON.stringify(payload)}\n\n`);
  };
  tick();
  const timer = setInterval(tick, 1000);
  req.on('close', () => clearInterval(timer));
  res.on('error', () => clearInterval(timer));
}

setInterval(() => { S.syncChain().catch(() => {}); }, 6000);
S.syncChain().catch(() => {});

let opsReport = null;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname === '/api/stream') return stream(req, res, url);
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/punk/') || url.pathname.startsWith('/nft/')) {
      return await api(req, res, url);
    }
    // the guided deck is the product now; the original lab lives on at /classic
    if (url.pathname === '/' || url.pathname === '/index.html') return staticFile(res, 'try.html');
    if (url.pathname === '/try') {
      res.writeHead(302, { location: '/' });
      return res.end();
    }
    if (url.pathname === '/classic') return staticFile(res, 'index.html');
    const cardM = url.pathname.match(/^\/card\/(\d+)\.(svg|json)$/);
    if (cardM) {
      const id = Number(cardM[1]);
      const origin = `https://${req.headers.host || 'dlt.kameloso.com'}`;
      try {
        const c = await S.readCard(id);
        if (cardM[2] === 'svg') {
          res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' });
          return res.end(renderCard(c));
        }
        const meta = {
          name: c.name,
          description: c.flavour,
          image: `${origin}/card/${id}.svg`,
          attributes: [
            { trait_type: 'HP', value: c.hp },
            { trait_type: 'Type', value: c.typeName },
            { trait_type: 'Stage', value: c.stage },
            { trait_type: 'Evolves from', value: c.evolvesFrom },
            { trait_type: 'Power', value: c.power },
            { trait_type: 'Attack', value: c.attack },
            { trait_type: 'Damage', value: c.damage },
            { trait_type: 'Weakness', value: c.weakness },
            { trait_type: 'Resistance', value: c.resistance },
            { trait_type: 'Retreat cost', value: c.retreat },
            { trait_type: 'Illustrator', value: c.illustrator },
            { trait_type: 'Number', value: `${c.number}/${c.total}` },
          ],
        };
        // a browser asks for HTML; a marketplace asks for JSON
        if ((req.headers.accept || '').includes('text/html')) {
          const rows = meta.attributes.filter((a) => a.value).map((a) => `<tr><th>${a.trait_type}</th><td>${a.value}</td></tr>`).join('');
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
          return res.end(`<!doctype html><html lang="en"><meta charset="utf-8">
<title>${meta.name} · DLT Lab</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{--ink:#111;--grey:#767676;--line:#e4e4e4;--red:#E30613}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--ink);font:16px/1.5 "Helvetica Neue",Helvetica,Arial,sans-serif}
header{border-top:5px solid var(--red);border-bottom:1px solid var(--line);padding:18px 32px;display:flex;justify-content:space-between;align-items:baseline}
header b{letter-spacing:.34em;font-size:12px}
header a{color:var(--grey);font-size:12px;text-decoration:none}
main{max-width:900px;margin:0 auto;padding:40px 32px 64px;display:grid;grid-template-columns:300px 1fr;gap:36px}
img{width:300px;border:1px solid var(--line)}
h1{font-size:34px;line-height:1.08;margin:0 0 10px;letter-spacing:-.02em}
p.flavour{color:var(--grey);margin:0 0 24px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:7px 0;border-bottom:1px solid var(--line);font-weight:400}
th{color:var(--grey);width:42%;letter-spacing:.06em;text-transform:uppercase;font-size:10px}
pre{margin:28px 0 0;padding:16px;background:#fafafa;border:1px solid var(--line);font-size:11px;overflow:auto}
footer{padding:0 32px 48px;color:var(--grey);font-size:11px}
@media(max-width:720px){main{grid-template-columns:1fr}img{width:100%;max-width:300px}}
</style>
<header><b>DLT LAB</b><a href="/card/${id}.json">raw json</a></header>
<main>
  <div><img src="/card/${id}.svg" alt="${meta.name}"></div>
  <div>
    <h1>${meta.name}</h1>
    <p class="flavour">${meta.description}</p>
    <table>${rows}</table>
    <pre>${JSON.stringify(meta, null, 2).replace(/</g, '&lt;')}</pre>
  </div>
</main>
<footer>ERC-721 metadata for token ${id} · DLT Lab, a testnet exercise</footer>
</html>`);
        }
        return send(res, 200, meta);
      } catch (e) { return fail(res, 404, e?.shortMessage || e.message); }
    }
    if (url.pathname === '/screen') return staticFile(res, 'screen.html');
    if (url.pathname === '/admin') return staticFile(res, 'admin.html');
    if (url.pathname === '/stats') return staticFile(res, 'stats.html');
    if (staticFile(res, url.pathname.slice(1))) return;
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  } catch (e) {
    console.error('[http]', e);
    if (!res.headersSent) fail(res, 500, e.message);
  }
});

S.load();
await S.refreshChain().catch(() => {});

setInterval(() => S.refreshChain().catch(() => {}), 4000);

// keep cached balances fresh without hammering the RPC:
// a rotating window so every wallet, not just the first four, gets read
let cursor = 0;
setInterval(() => {
  const list = [...S.S.players.values()].filter((p) => p.ready);
  if (!list.length) return;
  const batch = [];
  for (let i = 0; i < 4 && i < list.length; i++) batch.push(list[cursor++ % list.length]);
  Promise.all(batch.map((p) => S.refresh(p).catch(() => {})));
}, 900);

server.listen(PORT, () => {
  console.log(`[alpine] :${PORT} phase=${S.S.phase} players=${S.S.players.size}`);
  console.log(`[alpine] labs=${LAB} swiss=${SWISS} pools=${POOL_A} ${POOL_B}`);
  // a stale mock feed prices at zero and empties the fund, so restamp on boot
  // and every six hours without waiting for an operator to notice
  setTimeout(() => S.refreshFeeds().catch(() => {}), 8000);
  setInterval(() => S.refreshFeeds().catch(() => {}), 6 * 3600 * 1000).unref();
});
