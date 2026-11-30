import { rpc, hasWallet, describe, connectWalletConnect, loadLocalKey, hasPaperWallet } from '/wallet.js';

const view = document.getElementById('view');
const live = document.getElementById('live');
const pill = document.getElementById('phasePill');

let CFG = null;
let S = null;
let ADDR = null;
let SIGNED = false;
let TAB = 'fund';
let lastPhase = '';
let POOL = 'A';
let DIR = 'LAB';
let key = '';
let busy = false;
let skew = 0;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (v, d = 0) => {
  const n = Number(v) / 1e18;
  return n.toLocaleString('en-CH', { maximumFractionDigits: d, minimumFractionDigits: 0 });
};
const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '');
const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
const deepLink = () => `https://metamask.app.link/dapp/${location.host}${location.pathname}`;

async function post(url, b = {}) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b), credentials: 'same-origin' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `failed (${r.status})`);
  return d;
}

function err(msg) {
  const el = $('err');
  if (el) {
    el.textContent = msg;
    el.className = 'card';
    el.style.cssText = 'border-color:#5b1626;background:#17060c;color:#fecdd3;font:13px ui-monospace,monospace;margin-top:12px';
  }
}

async function connect(kind = 'injected') {
  busy = true;
  render(true);
  try {
    if (kind === 'local') {
      // paper wallet: no prompt, the key is already in this tab
    } else if (kind === 'wc') {
      await connectWalletConnect(CFG.wcProjectId, CFG.chainId);
    } else {
      if (!hasWallet()) throw new Error('No wallet in this browser. Try WalletConnect.');
      await rpc('eth_requestAccounts');
    }
    const [address] = await rpc('eth_accounts');
    ADDR = address;
    const { message } = await post('/api/auth/challenge', { address });
    const signature = await rpc('personal_sign', [message, address]);
    await post('/api/auth/verify', { address, signature });
    SIGNED = true;
    subscribe();
  } catch (e) {
    err(describe(e));
  } finally {
    busy = false;
    render(true);
  }
}

let es = null;
function subscribe() {
  if (es) es.close();
  es = new EventSource('/api/stream');
  es.addEventListener('state', (ev) => {
    S = JSON.parse(ev.data);
    skew = S.serverTime - Date.now();
    render();
  });
}

// ------------------------------------------------------------------- panels

const TX_LABEL = {
  gas: 'Gas pot',
  token: 'Token deployed',
  punk: 'Punk minted',
  swap: 'Swap',
  liquidity: 'Liquidity',
  pool: 'Market opened',
};

function walletCard(me) {
  return `<div class="card">
    <div class="kv" style="border:0;padding-bottom:4px"><span>wallet, read from chain</span><b class="mono">${short(me.labWallet || me.address)}</b></div>
    <div class="stats" style="margin-top:6px;grid-template-columns:repeat(4,1fr)">
      <div class="stat">ETH<b id="wEth">…</b></div>
      <div class="stat">LAB<b id="wLab">…</b></div>
      <div class="stat">SWISS<b id="wSwiss">…</b></div>
      <div class="stat">PUNKS<b id="wPunks">…</b></div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;gap:12px">
      <span class="muted mono" id="wBlock">reading…</span>
      <button class="btn ghost" id="wRefresh" style="width:auto;padding:10px 16px">Refresh</button>
    </div>
  </div>`;
}

async function readWallet(addr) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  try {
    const r = await fetch('/api/wallet?address=' + addr).then((x) => x.json());
    if (r.error) throw new Error(r.error);
    const eth = (Number(r.eth) / 1e18).toFixed(5);
    const lab = (Number(r.lab) / 1e18).toLocaleString('en-CH', { maximumFractionDigits: 2 });
    const swiss = (Number(r.swiss) / 1e18).toLocaleString('en-CH', { maximumFractionDigits: 2 });
    set('wEth', eth);
    set('wLab', lab);
    set('wSwiss', swiss);
    set('wPunks', r.punks);
    set('wBlock', 'block ' + Number(r.block).toLocaleString('en-CH'));
  } catch (e) {
    const el = document.getElementById('wBlock');
    if (el) el.textContent = 'read failed';
  }
}

function txTable(me) {
  const txs = me?.txs || [];
  if (!txs.length) return '';
  return `<div class="card">
    <div class="kv" style="border:0;padding-bottom:4px"><span>your transactions</span><b class="muted">${txs.length}</b></div>
    <table class="tx">
      <thead><tr><th>action</th><th>hash</th><th style="text-align:right">time</th></tr></thead>
      <tbody>
        ${txs
          .map(
            (t) => `<tr>
          <td>${esc(TX_LABEL[t.type] || t.type)}${t.detail ? ` <span class="muted">${esc(t.detail)}</span>` : ''}</td>
          <td><a class="mono" href="https://sepolia.etherscan.io/tx/${t.hash}" target="_blank" rel="noopener">${t.hash.slice(0, 10)}…</a></td>
          <td style="text-align:right" class="muted mono">${new Date(t.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
        </tr>`
          )
          .join('')}
      </tbody>
    </table>
  </div>`;
}

function faucetCard(me) {
  return `<div class="card">
    <span class="tag">step 0</span>
    <h1 style="margin:14px 0 8px">Claim your gas.</h1>
    <p>This puts 0.0005 ETH and 1,000 LAB into your card, once per card.</p>
    <p>In 2010 a faucet gave five bitcoin to anyone who solved a captcha. People used it to test software, then forgot the password. Do the arithmetic at today's price, then go outside.</p>
    <p>You are claiming Sepolia ETH, which is worth nothing. That is the point.</p>
    <div class="kv"><span>address</span><b class="mono">${short(me.address)}</b></div>
    <div style="height:16px"></div>
    ${
      busy || me.claiming
        ? `<div class="nyan"><img class="nyan-img" src="/nyan.gif" alt="cat" /></div>
           <p class="muted" style="margin:10px 0 0">Claiming gas. Two Sepolia transactions, about twenty seconds. The cat is not faster than the block time.</p>`

        : `<button class="btn" id="claim">Claim gas</button>
           <p class="muted" style="margin:12px 0 0">Two Sepolia transactions. Keep this tab open.</p>`
    }
  </div>`;
}

function fundPanel(me) {
  const g = S.gas || { goal: '0', raised: '0', backers: 0, funded: false };
  const eth = (v) => (Number(v) / 1e18).toFixed(4);
  const pct = Math.min(100, (Number(g.raised) / Math.max(Number(g.goal), 1)) * 100);

  if (g.funded) {
    return `<div class="card center">
      <div class="tag r4">gasless</div>
      <h1 style="margin:14px 0 6px">The room paid.</h1>
      <p>${eth(g.raised)} ETH from ${g.backers} ${g.backers === 1 ? 'backer' : 'backers'}. The pot pays for every wallet from here on.</p>
      <img id="cardImg" style="width:220px;border-radius:12px;margin:10px auto 0;display:block" alt="card" />
      <p class="muted mono" style="margin-top:14px">backer card #${me.cardId || ''}</p>
    </div>`;
  }

  return `<div class="card">
    <div class="tag r4">fund the lab</div>
    <h1 style="margin:14px 0 8px">Fund the gas.</h1>
    <p>Two hundred wallets need gas. Back the pot and you get a numbered card. The ETH pays for every transaction after this one.</p>
    <div class="bar" style="margin:18px 0 6px"><i style="width:${pct}%"></i></div>
    <div class="kv" style="border:0"><span>${eth(g.raised)} ETH raised</span><b>${g.backers} ${g.backers === 1 ? 'backer' : 'backers'}</b></div>
    <div style="height:14px"></div>
    ${
      me.cardId
        ? `<img id="cardImg" style="width:200px;border-radius:12px;display:block;margin:0 auto" alt="card" />
           <p class="center muted mono" style="margin-top:10px">you're backer #${me.cardId}</p>`
        : `<button class="btn" id="back" ${busy ? 'disabled' : ''}>Back the pot · 0.0001 ETH</button>`
    }
  </div>
  ${txTable(me)}
  ${walletCard(me)}`;
}


function factoryPanel(me) {
  const token = me?.token;
  const punk = me?.punk;

  const tokenBlock = token
    ? `<div class="kv"><span>your token</span><b>${esc(token.symbol)}</b></div>
       <div class="kv"><span>contract</span><a class="mono" href="https://sepolia.etherscan.io/address/${token.address}" target="_blank">${short(token.address)}</a></div>`
    : `<p>Deploy a real ERC-20 from your card. The full supply mints to that address.</p>
       <p>The Nyan Cat GIF sold as an NFT for 300 ETH. It is a cat with a pop tart for a body. You are about to make something with a felt hat and a cowbell.</p>
       <div class="field"><label for="tName">Token name</label><input id="tName" placeholder="Alpine Coin" maxlength="32" /></div>
       <div class="field"><label for="tSym">Symbol</label><input id="tSym" placeholder="ALP" maxlength="8" /></div>
       <button class="btn" id="mkToken" ${busy ? 'disabled' : ''}>Deploy my token</button>`;

  const punkBlock = punk
    ? `<div style="display:flex;gap:16px;align-items:center">
         <img class="punk" id="punkImg" alt="punk" />
         <div><b class="mono">#${punk.id}</b><p class="muted" style="margin:6px 0 0">yours, on Sepolia</p></div>
       </div>`
    : `<p style="margin-top:4px">Then mint a portrait. 200 exist; one is the Alphorn.</p>
       <button class="btn ghost" id="mkPunk" ${busy ? 'disabled' : ''}>Mint my punk</button>`;

  return `<div class="card"><h1 style="font-size:26px">The factory</h1>${tokenBlock}</div>
          <div class="card">${punkBlock}</div>
          ${txTable(me)}
          ${walletCard(me)}`;
}

function triviaPanel(me) {
  const q = me?.question;
  if (S.phase !== 'TRIVIA' && !me?.score) {
    return `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <span class="mono muted">Q 1 / 10</span>
        <span class="timer" style="color:#c9c9c7">6.0</span>
      </div>
      <div class="bar"><i style="width:0"></i></div>
      <h2 style="font-size:22px;margin:18px 0 12px">The round has not started.</h2>
      <p>Ten questions, six seconds each, shuffled per player. The host opens the round from the control room.</p>
      <p class="muted"><a href="/admin">Host: open the control room</a></p>
    </div>`;
  }
  if (!q) return `<div class="card center"><h1 style="font-size:26px">All ten answered.</h1><p>score ${me.score}</p></div>`;

  const answered = me.answered !== null && me.answered !== undefined;
  return `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <span class="mono muted">Q ${q.index + 1} / ${q.total}</span><span class="timer" id="timer">6.0</span>
    </div>
    <div class="bar"><i id="qbar" style="width:100%"></i></div>
    <h2 style="font-size:22px;margin:18px 0 16px">${esc(q.text)}</h2>
    ${q.options.map((o, i) => `<button class="opt ${answered && me.answered === i ? 'chosen' : ''}" data-choice="${i}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
    <div class="muted mono" style="margin-top:12px">score ${me.score}</div>
  </div>`;
}

function exchangePanel(me) {
  const pools = S.pools || {};
  const a = pools.A, b = pools.B;
  if (!a || !b) return `<div class="card center"><p>loading markets…</p></div>`;

  const card = (p, k, label) => `
    <div class="m ${POOL === k ? 'sel' : ''}" data-pool="${k}">
      <span class="mono muted">MARKET ${k}</span>
      <b>${p.price.toFixed(3)}</b>
      <span class="mono muted">SWISS per LAB</span>
    </div>`;

  return `<div class="card">
    <h1 style="font-size:26px">The exchange</h1>
    <p>Two markets quote the same pair. Buy where it is cheap, sell where it is dear.</p>
    <div class="mkt" id="mkts">${card(a, 'A')}${card(b, 'B')}</div>

    <div class="seg" id="dir">
      <button data-dir="LAB" class="${DIR === 'LAB' ? 'on' : ''}">LAB → SWISS</button>
      <button data-dir="SWISS" class="${DIR === 'SWISS' ? 'on' : ''}">SWISS → LAB</button>
    </div>

    <div class="field" style="margin:6px 0 0"><label for="amt">Amount</label><input id="amt" value="100" inputmode="decimal" /></div>
    <div class="kv" style="margin-top:10px"><span>you receive</span><b id="out"></b></div>
    <div class="kv"><span>price impact</span><b id="impact"></b></div>
    <div style="height:12px"></div>
    <button class="btn" id="swap" ${busy ? 'disabled' : ''}>Swap</button>
  </div>

  <div class="card">
    <div class="kv"><span>your LAB</span><b>${fmt(me?.lab || 0, 2)}</b></div>
    <div class="kv"><span>your SWISS</span><b>${fmt(me?.swiss || 0, 2)}</b></div>
    <div class="kv"><span>trades</span><b>${me?.trades || 0}</b></div>
  </div>
  ${txTable(me)}
  ${walletCard(me)}`;
}

function tabs() {
  const me = S?.me;
  const done = {
    fund: me?.cardId,
    factory: me?.token && me?.punk,
    trivia: me?.score > 0,
    exchange: me?.trades > 0,
  };
  return `<div class="tabs">
    ${['fund', 'factory', 'trivia', 'exchange']
      .map((t, i) => `<div class="tab ${TAB === t ? 'on' : ''} ${done[t] ? 'done' : ''}" data-tab="${t}">${String(i + 1).padStart(2, '0')} ${t === 'fund' ? 'gas' : t}</div>`)
      .join('')}
  </div>`;
}

let mounted = '';

function mount(k, html, after) {
  if (k !== mounted) {
    // a live state tick must not wipe what the student is typing
    const keep = {};
    for (const id of ['tName', 'tSym', 'handle', 'amt']) {
      const el = document.getElementById(id);
      if (el && el.value) keep[id] = el.value;
    }
    mounted = k;
    view.innerHTML = html;
    for (const [id, v] of Object.entries(keep)) {
      const el = document.getElementById(id);
      if (el && !el.value) el.value = v;
    }
    if (after) after();
  }
}

function render(force = false) {
  pill.textContent = S ? S.phase.toLowerCase() : 'connecting';
  if (force) mounted = '';

  if (!hasWallet()) {
    return mount('none', `<div class="card"><h1>Connect a wallet.</h1>
      <p>${isMobile() ? 'Safari has no wallet. WalletConnect opens your wallet app and comes back here.' : 'No wallet extension here. Use WalletConnect and scan with your phone.'}</p>
      <button class="btn" id="wcOnly" ${busy ? 'disabled' : ''}>WalletConnect</button>
      ${isMobile() ? `<div style="height:10px"></div><a class="btn ghost" style="display:block;text-align:center;text-decoration:none;box-sizing:border-box" href="${deepLink()}">Open in MetaMask app</a>` : ''}</div>`, () => {
      $('wcOnly').onclick = () => connect('wc');
    });
  }
  if (!SIGNED) {
    return mount('auth', `<div class="card">
      <h1>One lab, <em>three apps</em>.</h1>
      <p>Make a token, mint a portrait, answer ten questions, then trade against a real pool.</p>
      ${hasPaperWallet() ? `<button class="btn" id="connect" ${busy ? 'disabled' : ''}>Continue as ${short(window.__local.address)}</button>` : `${isMobile() ? '' : `<button class="btn" id="connect" ${busy ? 'disabled' : ''}>${busy ? 'Connecting…' : 'Browser wallet'}</button><div style="height:10px"></div>`}<button class="btn ${isMobile() ? '' : 'ghost'}" id="connectWc" ${busy ? 'disabled' : ''}>WalletConnect</button>`}
      ${isMobile() && !CFG.wcProjectId ? `<div style="height:10px"></div><a class="btn ghost" style="display:block;text-align:center;text-decoration:none;box-sizing:border-box" href="${deepLink()}">Open in MetaMask app</a>` : ''}
      ${CFG.wcProjectId ? '<p class="muted" style="margin:12px 0 0">WalletConnect opens your wallet app, or shows a QR if you are on a laptop.</p>' : '<p class="muted" style="margin:12px 0 0">WalletConnect needs a project id. Add WC_PROJECT_ID on the server to switch it on.</p>'}
    </div>`, () => {
      $('connect').onclick = () => connect(hasPaperWallet() ? 'local' : 'injected');
      const wcBtn = $('connectWc');
      if (wcBtn) wcBtn.onclick = () => connect('wc');
    });
  }
  if (!S) return;
  if (!S.me) {
    return mount('register', `<div class="card"><h1>Pick a name.</h1><p>This is what the room sees on the leaderboard.</p>
      <div class="field"><label for="handle">Handle</label><input id="handle" placeholder="jordan" maxlength="20" /></div>
      <button class="btn" id="reg">Enter</button></div>`, () => {
        $('reg').onclick = async () => {
          try { await post('/api/register', { handle: $('handle').value.trim() }); mounted = ''; render(true); }
          catch (e) { err(e.message); }
        };
      });
  }

  if (!S.me.funded) {
    return mount('faucet' + (S.me.claiming ? ':claiming' : ''), faucetCard(S.me), () => {
      const c = $('claim');
      if (!c) return; // the cat is up, a claim is already running
      c.onclick = async () => {
        busy = true; render(true);
        try { await post('/api/faucet'); } catch (e) { err(e.message); }
        finally { busy = false; render(true); }
      };
    });
  }

  if (S.phase === 'GAS' && lastPhase !== 'GAS') TAB = 'fund';
  lastPhase = S.phase;

  const k = [TAB, S.phase, S.me.question?.index, S.me.token?.address, S.me.punk?.id, S.me.txs?.length, busy, POOL, DIR].join('|');
  if (force || k !== key) {
    key = k;
    const body = TAB === 'fund' ? fundPanel(S.me) : TAB === 'factory' ? factoryPanel(S.me) : TAB === 'trivia' ? triviaPanel(S.me) : exchangePanel(S.me);
    mounted = '';
    mount(k, tabs() + body, bind);
    if (document.getElementById('wEth')) readWallet(S.me.labWallet || S.me.address);
    if (TAB === 'fund' && S.me.cardId) loadCard(S.me.cardId);
    if (S.me.punk && TAB === 'factory') loadPunk(S.me.punk.id);
    if (TAB === 'exchange') quote();
  }
  live.textContent = `you: ${S.me.handle} · ${fmt(S.me.lab)} LAB · room: ${S.counts.players} wallets · ${S.counts.trades} trades`;
}

function bind() {
  document.querySelectorAll('[data-tab]').forEach((el) => {
    el.onclick = () => { TAB = el.dataset.tab; render(true); };
  });
  const t = $('mkToken');
  if (t) t.onclick = async () => {
    busy = true; render(true);
    try { await post('/api/factory/token', { name: $('tName').value, symbol: $('tSym').value, supply: 1000000 }); }
    catch (e) { err(e.message); }
    finally { busy = false; render(true); }
  };
  const pk = $('mkPunk');
  if (pk) pk.onclick = async () => {
    busy = true; render(true);
    try { await post('/api/factory/punk'); } catch (e) { err(e.message); } finally { busy = false; render(true); }
  };
  document.querySelectorAll('[data-choice]').forEach((el) => {
    el.onclick = async () => {
      try { await post('/api/answer', { q: S.me.question.index, choice: Number(el.dataset.choice) }); }
      catch (e) { err(e.message); }
    };
  });
  document.querySelectorAll('[data-pool]').forEach((el) => {
    el.onclick = () => { POOL = el.dataset.pool; render(true); };
  });
  document.querySelectorAll('[data-dir]').forEach((el) => {
    el.onclick = () => { DIR = el.dataset.dir; render(true); };
  });
  const amt = $('amt');
  if (amt) amt.oninput = () => quote();
  const wr = $('wRefresh');
  if (wr) wr.onclick = () => readWallet(S.me.labWallet || S.me.address);
  const back = $('back');
  if (back) back.onclick = async () => {
    busy = true; render(true);
    try { await post('/api/fund'); } catch (e) { err(e.message); }
    finally { busy = false; render(true); }
  };
  const sw = $('swap');
  if (sw) sw.onclick = async () => {
    busy = true; render(true);
    try {
      await post('/api/swap', { pool: POOL === 'A' ? CFG.poolA : CFG.poolB, tokenIn: DIR, amount: Number(amt.value || 0) });
    } catch (e) { err(e.message); } finally { busy = false; render(true); }
  };
}

async function quote() {
  const amt = $('amt');
  if (!amt || !CFG) return;
  const pool = POOL === 'A' ? CFG.poolA : CFG.poolB;
  try {
    const r = await fetch(`/api/quote?pool=${pool}&tokenIn=${DIR}&amount=${Number(amt.value || 0)}`).then((x) => x.json());
    if ($('out')) $('out').textContent = fmt(r.amountOut || 0, 2);
    if ($('impact')) $('impact').textContent = `${(r.priceImpact || 0).toFixed(2)}%`;
  } catch {}
}

async function loadCard(id) {
  try {
    const r = await fetch(`/api/card?id=${id}`).then((x) => x.json());
    const img = $('cardImg');
    if (img && r.svg) img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(r.svg)));
  } catch {}
}

async function loadPunk(id) {
  try {
    const r = await fetch(`/api/punk?id=${id}`).then((x) => x.json());
    const img = $('punkImg');
    if (img && r.svg) img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(r.svg)));
  } catch {}
}

(async function boot() {
  // paper wallet: http://host/#k=<private key>, fragment never hits the server
  const hashKey = (location.hash.match(/[#&]k=(0x[0-9a-fA-F]{64})/) || [])[1];
  if (hashKey) {
    localStorage.setItem('dlt_pk', hashKey);
    history.replaceState(null, '', location.pathname + location.search);
  }
  const pk = localStorage.getItem('dlt_pk');
  if (pk) {
    try { await loadLocalKey(pk); } catch (e) { console.warn('[paper]', e.message); }
  }

  try { CFG = await fetch('/api/config').then((r) => r.json()); } catch { CFG = {}; }
  if (CFG.admin) {
    const top = document.querySelector('.top');
    if (top && !document.getElementById('controlLink')) {
      const a = document.createElement('a');
      a.id = 'controlLink';
      a.href = '/admin';
      a.textContent = 'control';
      a.style.cssText = 'font-size:11px;letter-spacing:.18em;text-transform:uppercase;border:0;margin-right:auto;margin-left:18px;color:#767676';
      top.insertBefore(a, document.getElementById('phasePill'));
    }
  }
  try {
    if (hasWallet()) {
      const a = await rpc('eth_accounts');
      if (a && a.length) {
        ADDR = a[0];
        const st = await fetch('/api/state', { credentials: 'same-origin' }).then((r) => r.json());
        if (st.me) SIGNED = true;
      }
    }
  } catch (e) { console.warn(e); }
  subscribe();
  if (hasPaperWallet() && !SIGNED) setTimeout(() => connect('local'), 400);
  setInterval(() => {
    if (S && S.me && TAB === 'trivia') {
      const t = $('timer');
      if (t && S.trivia.index >= 0) {
        const end = S.trivia.startedAt + (S.trivia.index + 1) * S.trivia.qMs;
        const left = Math.max(0, end - (Date.now() + skew));
        t.textContent = (left / 1000).toFixed(1);
        const bar = $('qbar');
        if (bar) bar.style.width = `${(left / S.trivia.qMs) * 100}%`;
      }
    }
  }, 120);
})();
