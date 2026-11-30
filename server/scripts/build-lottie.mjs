// Builds the Lottie files used by the lab. Written as data, not hand-drawn,
// so the palette and timing stay in one place.
//
//   public/anim/shard-split.json    fractionality
//   public/anim/liquidation.json    collateral call
//   public/anim/relay.json          settlement speed

import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('public/anim');
fs.mkdirSync(OUT, { recursive: true });

const VIB = [0.36, 0.17, 0.53, 1]; // #5B2A86
const VIB_LIGHT = [0.61, 0.42, 0.84, 1]; // #9B6BD6
const RED = [0.89, 0.02, 0.07, 1]; // #E30613
const INK = [0.1, 0.1, 0.1, 1];
const WHITE = [1, 1, 1, 1];

// lottie needs easing on every keyframe or it drops the layer entirely
const EASE = { i: { x: 0.33, y: 1 }, o: { x: 0.66, y: 0 } };
const K = (t, s) => ({ t, s: Array.isArray(s) ? s : [s], ...EASE });

function shapeLayer({ ind, pos, size, color, radius = 2, scaleKeys, posKeys, opKeys, ip = 0, op = 60, rot = 0 }) {
  return {
    ddd: 0,
    ind,
    ty: 4,
    nm: `l${ind}`,
    sr: 1,
    ks: {
      o: opKeys ? { a: 1, k: opKeys } : { a: 0, k: 100 },
      r: { a: 0, k: rot },
      p: posKeys ? { a: 1, k: posKeys } : { a: 0, k: pos },
      a: { a: 0, k: [0, 0] },
      s: scaleKeys ? { a: 1, k: scaleKeys } : { a: 0, k: [100, 100] },
    },
    ao: 0,
    shapes: [
      {
        ty: 'gr',
        it: [
          { ty: 'rc', d: 1, s: { a: 0, k: size }, p: { a: 0, k: [0, 0] }, r: { a: 0, k: radius } },
          { ty: 'fl', c: { a: 0, k: color }, o: { a: 0, k: 100 }, r: 1 },
          { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
        ],
      },
    ],
    ip,
    op,
    st: 0,
    bm: 0,
  };
}

function ellipseLayer({ ind, pos, size, color, stroke = 0, opKeys, scaleKeys, ip = 0, op = 60 }) {
  const items = [
    { ty: 'el', d: 1, s: { a: 0, k: size }, p: { a: 0, k: [0, 0] } },
  ];
  if (stroke) {
    items.push({ ty: 'st', c: { a: 0, k: color }, o: { a: 0, k: 100 }, w: { a: 0, k: stroke }, lc: 2, lj: 1 });
  } else {
    items.push({ ty: 'fl', c: { a: 0, k: color }, o: { a: 0, k: 100 }, r: 1 });
  }
  items.push({ ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } });
  return {
    ddd: 0,
    ind,
    ty: 4,
    nm: `e${ind}`,
    sr: 1,
    ks: {
      o: opKeys ? { a: 1, k: opKeys } : { a: 0, k: 100 },
      r: { a: 0, k: 0 },
      p: { a: 0, k: pos },
      a: { a: 0, k: [0, 0] },
      s: scaleKeys ? { a: 1, k: scaleKeys } : { a: 0, k: [100, 100] },
    },
    ao: 0,
    shapes: [{ ty: 'gr', it: items }],
    ip,
    op,
    st: 0,
    bm: 0,
  };
}

const doc = (w, h, op, layers) => ({
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op,
  w,
  h,
  nm: 'lab',
  ddd: 0,
  assets: [],
  layers,
});

// ---------------------------------------------------------------- 1. split
// One bar becomes six tiles, which is the whole argument for fractionality.
{
  const cx = 200;
  const cy = 120;
  const layers = [];

  // the bar, present at the start and gone once the tiles take over
  layers.push(
    shapeLayer({
      ind: 1,
      pos: [cx, cy],
      size: [240, 64],
      color: VIB,
      radius: 4,
      posKeys: [K(0, [cx, cy]), K(12, [cx, cy]), K(18, [cx, cy])],
      opKeys: [K(0, 100), K(12, 100), K(16, 0)],
      op: 18,
    })
  );

  const tiles = 6;
  for (let i = 0; i < tiles; i++) {
    const startX = cx - 100 + i * 40;
    const gridX = 60 + (i % 3) * 140;
    const gridY = 190 + Math.floor(i / 3) * 70;
    layers.push(
      shapeLayer({
        ind: 2 + i,
        pos: [startX, cy],
        size: [34, 34],
        color: i % 2 ? VIB_LIGHT : VIB,
        radius: 2,
        posKeys: [K(0, [startX, cy]), K(14, [startX, cy]), K(34, [gridX, gridY])],
        scaleKeys: [K(0, [100, 100]), K(14, [100, 100]), K(20, [118, 118]), K(34, [100, 100])],
        opKeys: [K(0, 0), K(13, 0), K(15, 100), K(60, 100)],
        op: 60,
      })
    );
  }

  fs.writeFileSync(path.join(OUT, 'shard-split.json'), JSON.stringify(doc(400, 260, 60, layers)));
}

// ----------------------------------------------------------- 2. liquidation
// A position crosses its limit: the ring goes out, the shard falls.
{
  const cx = 200;
  const cy = 190;
  const layers = [
    ellipseLayer({
      ind: 1,
      pos: [cx, cy],
      size: [120, 120],
      color: RED,
      stroke: 6,
      scaleKeys: [K(0, [40, 40]), K(26, [260, 260])],
      opKeys: [K(0, 0), K(4, 90), K(26, 0)],
      op: 30,
    }),
    ellipseLayer({
      ind: 2,
      pos: [cx, cy],
      size: [60, 60],
      color: RED,
      scaleKeys: [K(0, [100, 100]), K(10, [140, 140]), K(26, [100, 100])],
      opKeys: [K(0, 100), K(26, 0)],
      op: 30,
    }),
    shapeLayer({
      ind: 3,
      pos: [cx, 80],
      size: [44, 44],
      color: VIB,
      radius: 3,
      posKeys: [K(0, [cx, 40]), K(18, [cx, cy])],
      rot: 12,
      op: 30,
    }),
    shapeLayer({
      ind: 4,
      pos: [cx, cy + 30],
      size: [90, 6],
      color: INK,
      radius: 3,
      opKeys: [K(0, 0), K(18, 0), K(20, 30), K(40, 0)],
      op: 45,
    }),
  ];

  fs.writeFileSync(path.join(OUT, 'liquidation.json'), JSON.stringify(doc(400, 300, 45, layers)));
}

// ----------------------------------------------------------------- 3. relay
// A shard moves down a chain of wallets, each hop a settlement.
{
  const layers = [];
  const y = 100;
  const nodes = 6;
  for (let i = 0; i < nodes; i++) {
    const x = 60 + i * 96;
    layers.push(
      shapeLayer({
        ind: 1 + i,
        pos: [x, y],
        size: [18, 18],
        color: INK,
        radius: 9,
        scaleKeys: [
          K(0, [100, 100]),
          K(i * 10, [100, 100]),
          K(i * 10 + 6, [150, 150]),
          K(i * 10 + 14, [100, 100]),
        ],
        opKeys: [K(0, 20), K(i * 10, 20), K(i * 10 + 6, 100), K(60, 100)],
        op: 60,
      })
    );
  }
  layers.push(
    shapeLayer({
      ind: 20,
      pos: [60, y],
      size: [26, 26],
      color: RED,
      radius: 13,
      posKeys: [K(0, [60, y]), K(50, [60 + (nodes - 1) * 96, y])],
      op: 60,
    })
  );

  fs.writeFileSync(path.join(OUT, 'relay.json'), JSON.stringify(doc(620, 200, 60, layers)));
}

// ------------------------------------------------------------------ 4. audit
// Every action links to the next, and anyone can check the chain.
{
  const layers = [];
  const y = 130;
  const nodes = 5;
  for (let i = 0; i < nodes; i++) {
    const x = 70 + i * 70;
    layers.push(
      shapeLayer({
        ind: 1 + i,
        pos: [x, y],
        size: [40, 40],
        color: i === nodes - 1 ? VIB_LIGHT : VIB,
        radius: 3,
        scaleKeys: [K(0, [0, 0]), K(i * 8, [0, 0]), K(i * 8 + 10, [110, 110]), K(i * 8 + 16, [100, 100])],
        op: 60,
      })
    );
    if (i < nodes - 1) {
      layers.push(
        shapeLayer({
          ind: 10 + i,
          pos: [x + 35, y],
          size: [30, 2],
          color: INK,
          radius: 1,
          opKeys: [K(0, 0), K(i * 8 + 8, 0), K(i * 8 + 14, 60), K(60, 60)],
          op: 60,
        })
      );
    }
  }

  // the check badge
  layers.push(
    ellipseLayer({
      ind: 30,
      pos: [70 + (nodes - 1) * 70, y],
      size: [56, 56],
      color: RED,
      scaleKeys: [K(0, [0, 0]), K(44, [0, 0]), K(50, [120, 120]), K(54, [100, 100])],
      op: 60,
    })
  );
  layers.push(
    shapeLayer({
      ind: 31,
      pos: [70 + (nodes - 1) * 70, y + 1],
      size: [16, 4],
      color: WHITE,
      radius: 2,
      rot: 45,
      scaleKeys: [K(0, [0, 0]), K(50, [0, 0]), K(54, [100, 100])],
      op: 60,
    })
  );
  layers.push(
    shapeLayer({
      ind: 32,
      pos: [70 + (nodes - 1) * 70 + 6, y + 6],
      size: [26, 4],
      color: WHITE,
      radius: 2,
      rot: -45,
      scaleKeys: [K(0, [0, 0]), K(50, [0, 0]), K(54, [100, 100])],
      op: 60,
    })
  );

  fs.writeFileSync(path.join(OUT, 'audit.json'), JSON.stringify(doc(460, 260, 60, layers)));
}

console.log('wrote', fs.readdirSync(OUT).join(', '));
