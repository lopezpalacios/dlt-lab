const stage = document.getElementById('stage');
let S = null;
let key = '';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const head = (k, b) => `<div class="kicker">${k}</div>${b}`;

function render() {
  if (!S) return;
  const k = `${S.phase}:${S.trivia.index}:${S.counts.trades}:${S.counts.punks}`;
  if (k !== key) {
    key = k;
    stage.innerHTML = view();
  }
  const t = document.getElementById('clock');
  if (t && S.phase === 'TRIVIA' && S.trivia.index >= 0) {
    const end = S.trivia.startedAt + (S.trivia.index + 1) * S.trivia.qMs;
    t.textContent = (Math.max(0, end - S.serverTime) / 1000).toFixed(1);
  }
  const bar = document.getElementById('bar');
  if (bar && S.gas) {
    bar.style.width = `${Math.min(100, (Number(S.gas.raised) / Math.max(Number(S.gas.goal), 1)) * 100)}%`;
  }
}

function view() {
  const c = S.counts;
  const p = S.pools || {};

  if (S.phase === 'GAS') {
    const g = S.gas || { raised: '0', goal: '1', backers: 0, funded: false };
    if (g.funded) {
      return head('the room paid', `<div class="huge">GASLESS</div>
        <div class="rule"></div>
        <div class="row"><div><div class="num">${g.backers}</div><div class="lbl">backers</div></div>
        <div><div class="num">${(Number(g.raised) / 1e18).toFixed(3)}</div><div class="lbl">ETH raised</div></div></div>`);
    }
    const pct = Math.min(100, (Number(g.raised) / Math.max(Number(g.goal), 1)) * 100);
    return head('fund the gas', `<div class="huge">${(Number(g.raised) / 1e18).toFixed(4)}</div>
      <div class="lbl">of ${(Number(g.goal) / 1e18).toFixed(2)} ETH · ${g.backers} backers</div>
      <div style="height:1.6vw"></div>
      <div style="height:3px;background:#e2e2e0;width:100%"><div id="bar" style="height:100%;background:#e30613;width:${pct}%"></div></div>`);
  }

  if (S.phase === 'LOBBY') {
    return head('dlt lab', `<div style="display:grid;grid-template-columns:1.6fr 1fr;gap:6vw;align-items:end">
      <div class="huge">One lab,<br>three apps.</div>
      <div style="border-left:1px solid var(--line);padding-left:4vw">
        <div class="num" style="font-size:9vw">${c.players}</div>
        <div class="lbl">wallets</div>
      </div></div>`);
  }

  if (S.phase === 'FACTORY') {
    return head('the factory', `<div class="row">
      <div><div class="num">${c.tokens}</div><div class="lbl">tokens</div></div>
      <div><div class="num">${c.punks}</div><div class="lbl">punks</div></div></div>
      <div class="feed">${S.feed.filter((f) => f.type === 'punk').slice(0, 3).map((f) => esc(f.text)).join('<br>')}</div>`);
  }

  if (S.phase === 'TRIVIA') {
    if (S.trivia.index < 0) return head('trivia', '<div class="huge">locked</div>');
    return head(`question ${S.trivia.index + 1} of ${S.trivia.n}`,
      `<div class="num" id="clock">6.0</div><div class="lbl">seconds</div>`);
  }

  if (S.phase === 'EXCHANGE') {
    const a = p.A ? p.A.price : 0;
    const b = p.B ? p.B.price : 0;
    const dear = a > b ? 'A' : 'B';
    return head('the exchange', `<div class="prices">
        <div><div class="lbl" style="margin:0 0 1vw">market A</div><div class="p ${dear === 'A' ? 'red' : ''}">${a.toFixed(3)}</div></div>
        <div><div class="lbl" style="margin:0 0 1vw">market B</div><div class="p ${dear === 'B' ? 'red' : ''}">${b.toFixed(3)}</div></div>
      </div>
      <div class="lbl" style="margin-top:1.6vw">gap ${Math.abs(a - b).toFixed(3)} SWISS</div>`);
  }

  if (S.phase === 'CEREMONY' || S.phase === 'END') {
    const w = S.winners;
    const name = (x) => (x ? esc(x.slice(0, 8)) : '');
    return head('winners', `<div class="huge">Champions</div>
      <div class="feed" style="font-size:18px;line-height:2.2">trivia · ${name(w.trivia)}<br>trader · ${name(w.trader)}<br>punk · ${name(w.punk)}</div>`);
  }

  return head(S.phase, '');
}

const es = new EventSource('/api/stream?screen=1');
es.addEventListener('state', (ev) => { S = JSON.parse(ev.data); render(); });
setInterval(render, 150);
