// Pure logic, kept out of the chain-facing modules so it can be tested without
// a network, a wallet, or a twelve second block time.

export const E18 = 10n ** 18n;

/// Parse a human amount into token units with six decimals of input precision.
export function units(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) throw new Error('amount must be a positive number');
  const scaled = Math.round(n * 1e6);
  if (scaled <= 0) throw new Error('amount is too small');
  return BigInt(scaled) * 10n ** 12n;
}

/// Score a set of on-chain picks. `picks[i]` is the contract's stored value:
/// 0 means unanswered, otherwise the chosen index plus one.
export function scoreFrom(questions, picks) {
  let score = 0;
  const rows = questions.map((q, i) => {
    const stored = Number(picks[i] || 0);
    const pick = stored > 0 ? stored - 1 : null;
    const correct = pick !== null && pick === q.answer;
    if (correct) score += 1;
    return { id: q.id, pick, correct };
  });
  return { score, answered: rows.filter((r) => r.pick !== null).length, rows };
}

/// Aggregate a session's transactions. `gasFor(hash)` returns {gasUsed, gasPrice}
/// or null. Used by the report so the numbers are computed in one place.
export function summariseTxs(txs, gasFor = () => null) {
  const byType = {};
  let gasWei = 0n;
  let gasTxs = 0;
  let valueMoved = 0;
  for (const t of txs) {
    byType[t.type] = (byType[t.type] || 0) + 1;
    const g = gasFor(t.hash);
    if (g) {
      gasWei += BigInt(g.gasUsed) * BigInt(g.gasPrice);
      gasTxs += 1;
    }
    const m = /([\d.]+)/.exec(t.detail || '');
    if (m && ['transfer', 'sent', 'received', 'swap'].includes(t.type)) valueMoved += Number(m[1]);
  }
  return { byType, gasWei, gasTxs, valueMoved };
}

/// The busiest minute and the most active wallet, for the report's fun figures.
export function highlights(txs) {
  const minutes = {};
  const perWallet = {};
  for (const t of txs) {
    if (!t.at) continue;
    const k = Math.floor(t.at / 60000);
    minutes[k] = (minutes[k] || 0) + 1;
    if (t.who) perWallet[t.who] = (perWallet[t.who] || 0) + 1;
  }
  const busiest = Object.entries(minutes).sort((a, b) => b[1] - a[1])[0];
  const top = Object.entries(perWallet).sort((a, b) => b[1] - a[1])[0];
  return {
    busiest: busiest ? { at: Number(busiest[0]) * 60000, count: busiest[1] } : null,
    topWallet: top ? { who: top[0], count: top[1] } : null,
    perMinute: Object.entries(minutes)
      .map(([k, n]) => ({ at: Number(k) * 60000, n }))
      .sort((a, b) => a.at - b.at),
  };
}

/// Card fields are truncated to what the contract will store, so the UI cannot
/// send a string the contract rejects and the metadata matches what is on chain.
export function cardForChain(card) {
  const str = (v, max, fallback = '') => String(v ?? fallback).slice(0, max);
  return {
    name: str(card.name, 39, 'Untitled'),
    kind: str(card.kind, 40, 'Unknown Pokemon'),
    stage: str(card.stage, 20, 'Basic'),
    evolvesFrom: str(card.evolvesFrom, 30, 'None'),
    hp: Math.min(999, Math.max(1, Number(card.hp) || 60)),
    typeName: str(card.typeName, 20, 'Fire'),
    power: str(card.power, 40),
    powerText: str(card.powerText, 280),
    attack: str(card.attack, 40, 'Tackle'),
    attackText: str(card.attackText, 220),
    damage: Math.min(999, Math.max(0, Number(card.damage) || 10)),
    weakness: str(card.weakness, 20, 'None'),
    resistance: str(card.resistance, 20, 'None'),
    retreat: Math.min(5, Math.max(0, Number(card.retreat) || 0)),
    flavour: str(card.flavour, 160),
    illustrator: str(card.illustrator, 40, 'Anonymous'),
    number: Math.max(1, Number(card.number) || 1),
    total: Math.max(1, Number(card.total) || 102),
  };
}
