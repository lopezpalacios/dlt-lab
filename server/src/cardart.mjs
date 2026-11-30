// Draws the card from its on-chain fields. Same sections as a printed card:
// name and HP, stage line, art window, kind line, power, attack, the bottom
// row, flavour, illustrator and set number.

const TYPE = {
  Fire: ['#e8542e', '#f7a03a'],
  Water: ['#2f7fd4', '#6fc3e8'],
  Grass: ['#3f9b4f', '#8fd17a'],
  Electric: ['#e6b422', '#f7e07a'],
  Psychic: ['#8a4fbf', '#c39be0'],
  Fighting: ['#a4552c', '#d79b6b'],
  Metal: ['#6d7b86', '#b9c4cc'],
  Dark: ['#3b3b46', '#7a7a8c'],
  Flying: ['#5f8fd6', '#a9c8f0'],
  Fairy: ['#d95f9a', '#f2b1cd'],
  Dragon: ['#7a5cc4', '#b9a6ea'],
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wrap(text, per) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > per) { if (line) lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

export function renderCard(c) {
  const [a, b] = TYPE[c.typeName] || ['#6d7b86', '#c9d2d8'];
  const powerLines = wrap(c.powerText, 62);
  const attackLines = wrap(c.attackText, 54);
  const flavourLines = wrap(c.flavour, 58);
  const retreat = '●'.repeat(Math.min(5, c.retreat));

  const art = `
    <rect x="26" y="170" width="548" height="300" fill="url(#art)" stroke="#1a1a1a" stroke-width="2"/>
    <circle cx="300" cy="320" r="96" fill="rgba(255,255,255,.16)"/>
    <path d="M300 236 l78 44 v88 l-78 44 -78 -44 v-88 z" fill="rgba(255,255,255,.22)" stroke="#fff" stroke-opacity=".5"/>
    <circle cx="300" cy="330" r="26" fill="#1a1a1a" opacity=".22"/>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 840" width="600" height="840">
  <defs>
    <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/>
    </linearGradient>
    <linearGradient id="art" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/>
    </linearGradient>
  </defs>
  <rect width="600" height="840" rx="18" fill="url(#card)"/>
  <rect x="16" y="16" width="568" height="808" rx="10" fill="#f7f2e0" stroke="#d8b23a" stroke-width="6"/>

  <text x="30" y="56" font-family="Helvetica,Arial,sans-serif" font-size="14" font-weight="700" fill="#1a1a1a">${esc(c.stage).toUpperCase()}</text>
  <text x="30" y="82" font-family="Helvetica,Arial,sans-serif" font-size="34" font-weight="700" fill="#1a1a1a">${esc(c.name)}</text>
  <text x="570" y="62" text-anchor="end" font-family="Helvetica,Arial,sans-serif" font-size="20" font-weight="700" fill="#c0392b">${esc(String(c.hp))} HP</text>
  <text x="570" y="82" text-anchor="end" font-family="Helvetica,Arial,sans-serif" font-size="12" fill="#555">${esc(c.typeName)}</text>
  ${c.evolvesFrom && c.evolvesFrom !== 'None' ? `<text x="30" y="108" font-family="Helvetica,Arial,sans-serif" font-size="12" fill="#444">Evolves from ${esc(c.evolvesFrom)}</text>` : ''}
  <text x="30" y="${c.evolvesFrom && c.evolvesFrom !== 'None' ? 128 : 108}" font-family="Helvetica,Arial,sans-serif" font-size="12" fill="#444">${esc(c.kind)}</text>

  ${art}

  <text x="30" y="502" font-family="Helvetica,Arial,sans-serif" font-size="15" font-weight="700" fill="#1a1a1a">${esc(c.power)}</text>
  ${powerLines.map((l, i) => `<text x="30" y="${524 + i * 18}" font-family="Helvetica,Arial,sans-serif" font-size="13" fill="#222">${esc(l)}</text>`).join('')}

  <rect x="26" y="596" width="548" height="1" fill="#1a1a1a"/>
  <text x="30" y="626" font-family="Helvetica,Arial,sans-serif" font-size="15" font-weight="700" fill="#1a1a1a">${esc(c.attack)}</text>
  ${attackLines.map((l, i) => `<text x="30" y="${646 + i * 18}" font-family="Helvetica,Arial,sans-serif" font-size="13" fill="#222">${esc(l)}</text>`).join('')}
  <text x="570" y="640" text-anchor="end" font-family="Helvetica,Arial,sans-serif" font-size="40" font-weight="700" fill="#1a1a1a">${esc(String(c.damage))}</text>
  <rect x="26" y="678" width="548" height="1" fill="#1a1a1a"/>

  <text x="30" y="702" font-family="Helvetica,Arial,sans-serif" font-size="11" fill="#555">weakness</text>
  <text x="30" y="720" font-family="Helvetica,Arial,sans-serif" font-size="14" font-weight="700" fill="#1a1a1a">${esc(c.weakness)}</text>
  <text x="250" y="702" font-family="Helvetica,Arial,sans-serif" font-size="11" fill="#555">resistance</text>
  <text x="250" y="720" font-family="Helvetica,Arial,sans-serif" font-size="14" font-weight="700" fill="#1a1a1a">${esc(c.resistance)}</text>
  <text x="570" y="702" text-anchor="end" font-family="Helvetica,Arial,sans-serif" font-size="11" fill="#555">retreat cost</text>
  <text x="570" y="722" text-anchor="end" font-family="Helvetica,Arial,sans-serif" font-size="16" fill="#1a1a1a">${retreat || '—'}</text>

  <rect x="26" y="740" width="548" height="56" fill="#efe6c8" stroke="#c9a94a" stroke-width="1"/>
  ${flavourLines.slice(0, 2).map((l, i) => `<text x="40" y="${764 + i * 18}" font-family="Georgia,serif" font-style="italic" font-size="13" fill="#3a3320">${esc(l)}</text>`).join('')}
  <text x="30" y="816" font-family="Helvetica,Arial,sans-serif" font-size="11" fill="#444">Illus. ${esc(c.illustrator)}</text>
  <text x="570" y="816" text-anchor="end" font-family="Helvetica,Arial,sans-serif" font-size="11" fill="#444">${esc(String(c.number))}/${esc(String(c.total))}</text>
</svg>`;
}
