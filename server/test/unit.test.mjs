import test from 'node:test';
import assert from 'node:assert/strict';
import { units, scoreFrom, summariseTxs, highlights, cardForChain } from '../src/logic.mjs';
import { renderCard } from '../src/cardart.mjs';

test('units: whole amounts land on 18 decimals', () => {
  assert.equal(units(1), 10n ** 18n);
  assert.equal(units(10), 10n * 10n ** 18n);
  assert.equal(units('2.5'), 25n * 10n ** 17n);
});

test('units: fractional input keeps six decimals of precision', () => {
  assert.equal(units(0.000001), 10n ** 12n);
  assert.equal(units('0.333333'), 333333n * 10n ** 12n);
  // below the input precision it rounds to zero and must be refused, not sent
  assert.throws(() => units(0.0000001), /too small/);
});

test('units: refuses nonsense instead of sending zero', () => {
  for (const bad of [0, -1, 'abc', NaN, undefined, null]) {
    assert.throws(() => units(bad), /positive number/);
  }
});

const QS = [
  { id: 1, answer: 2 },
  { id: 2, answer: 0 },
  { id: 3, answer: 3 },
];

test('scoreFrom: an unanswered question is not a wrong answer', () => {
  const r = scoreFrom(QS, [0, 0, 0]);
  assert.equal(r.score, 0);
  assert.equal(r.answered, 0);
  assert.deepEqual(r.rows.map((x) => x.pick), [null, null, null]);
});

test('scoreFrom: the contract stores choice plus one', () => {
  const r = scoreFrom(QS, [3, 1, 4]); // 3 -> index 2 (right), 1 -> 0 (right), 4 -> 3 (right)
  assert.equal(r.score, 3);
  assert.equal(r.answered, 3);
  assert.ok(r.rows.every((x) => x.correct));
});

test('scoreFrom: a wrong pick is recorded as picked and wrong', () => {
  const r = scoreFrom(QS, [1, 0, 0]);
  assert.equal(r.score, 0);
  assert.equal(r.answered, 1);
  assert.deepEqual(r.rows[0], { id: 1, pick: 0, correct: false });
});

test('summariseTxs: counts by type and sums gas from receipts', () => {
  const txs = [
    { type: 'transfer', hash: 'a', detail: '12.5 VIB' },
    { type: 'transfer', hash: 'b', detail: '1 VIB' },
    { type: 'swap', hash: 'c', detail: '2 in' },
    { type: 'deposit', hash: 'd', detail: '5 VIB' },
  ];
  const gas = { a: { gasUsed: 50000, gasPrice: 100 }, b: { gasUsed: 50000, gasPrice: 100 } };
  const r = summariseTxs(txs, (h) => gas[h] || null);
  assert.deepEqual(r.byType, { transfer: 2, swap: 1, deposit: 1 });
  assert.equal(r.gasTxs, 2);
  assert.equal(r.gasWei, 10_000_000n);
  assert.equal(r.valueMoved, 15.5); // 12.5 + 1 moved, 2 swapped in
});

test('summariseTxs: a transaction without a receipt is not counted as zero gas', () => {
  const r = summariseTxs([{ type: 'transfer', hash: 'x', detail: '1 VIB' }], () => null);
  assert.equal(r.gasTxs, 0);
  assert.equal(r.gasWei, 0n);
});

test('highlights: busiest minute and most active wallet', () => {
  const t0 = 1_700_000_000_000;
  const txs = [
    { at: t0, who: 'a' }, { at: t0 + 1000, who: 'a' }, { at: t0 + 120_000, who: 'b' },
  ];
  const h = highlights(txs);
  assert.equal(h.busiest.count, 2);
  assert.equal(h.topWallet.who, 'a');
  assert.equal(h.perMinute.length, 2);
});

test('cardForChain: clamps what the contract would reject', () => {
  const c = cardForChain({ name: 'x'.repeat(60), hp: 5000, damage: -4, retreat: 99, number: 0 });
  assert.equal(c.name.length, 39);
  assert.equal(c.hp, 999);
  assert.equal(c.damage, 0);
  assert.equal(c.retreat, 5);
  assert.equal(c.number, 1);
  assert.equal(c.illustrator, 'Anonymous');
});

test('cardForChain: keeps a good card intact', () => {
  const c = cardForChain({ name: 'Emberwing', hp: 120, typeName: 'Fire', damage: 100, retreat: 3 });
  assert.equal(c.name, 'Emberwing');
  assert.equal(c.hp, 120);
  assert.equal(c.damage, 100);
  assert.equal(c.retreat, 3);
});

test('renderCard: draws every section and escapes markup', () => {
  const svg = renderCard({
    name: 'Ember<b>wing', kind: 'Flame Pokemon', stage: 'Stage 2', evolvesFrom: 'Scorchling',
    hp: 120, typeName: 'Fire', power: 'Energy Burn', powerText: 'Turns energy to fire.',
    attack: 'Fire Spin', attackText: 'Discard two energy.', damage: 100,
    weakness: 'Water', resistance: 'Fighting', retreat: 3, flavour: 'Hot.',
    illustrator: 'Mitsuhiro Arita', number: 4, total: 102,
  });
  assert.match(svg, /^<svg/);
  assert.ok(svg.includes('Ember&lt;b&gt;wing'), 'name is escaped');
  assert.ok(!svg.includes('Ember<b>wing'), 'raw markup is not injected');
  assert.ok(svg.includes('120 HP'));
  assert.ok(svg.includes('Fire Spin'));
  assert.ok(svg.includes('4/102'));
  assert.ok(svg.includes('Mitsuhiro Arita'));
});

test('renderCard: a basic card has no ancestor line', () => {
  const svg = renderCard({ name: 'Mossling', kind: 'Seed Pokemon', stage: 'Basic', evolvesFrom: 'None', hp: 60, typeName: 'Grass', power: 'Sunlight', powerText: 'Heal.', attack: 'Vine Snap', attackText: 'Flip.', damage: 30, weakness: 'Fire', resistance: 'Water', retreat: 1, flavour: 'Sleepy.', illustrator: 'A', number: 1, total: 102 });
  assert.ok(!svg.includes('Evolves from'));
});

test('card presets: ten cards, every required section present', async () => {
  const { readFile } = await import('node:fs/promises');
  const cards = JSON.parse(await readFile(new URL('../data/cards.json', import.meta.url), 'utf8'));
  assert.equal(cards.length, 10);
  for (const c of cards) {
    for (const k of ['name', 'kind', 'stage', 'hp', 'typeName', 'power', 'attack', 'damage', 'weakness', 'resistance', 'retreat', 'illustrator', 'number']) {
      assert.ok(c[k] !== undefined, `${c.name || '?'} is missing ${k}`);
    }
    assert.ok(c.hp > 0 && c.hp <= 999, `${c.name} hp`);
    assert.ok(c.retreat >= 0 && c.retreat <= 5, `${c.name} retreat`);
  }
});

test('quiz questions: ten questions, answers inside the option range', async () => {
  const { readFile } = await import('node:fs/promises');
  const qs = JSON.parse(await readFile(new URL('../data/act6-questions.json', import.meta.url), 'utf8'));
  assert.equal(qs.length, 10);
  for (const q of qs) {
    assert.ok(q.options.length >= 2, `question ${q.id} needs options`);
    assert.ok(q.answer >= 0 && q.answer < q.options.length, `question ${q.id} answer out of range`);
    assert.ok(q.why && q.why.length > 20, `question ${q.id} needs an explanation`);
  }
});
