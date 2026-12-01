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

// ------------------------------------------------------------------- 5. seal
// Immutability: a block is stamped, the lock closes, and the record stays.
{
  const layers = [];
  const y = 120;
  // three blocks in a row
  for (let i = 0; i < 3; i++) {
    const x = 110 + i * 140;
    layers.push(
      shapeLayer({
        ind: 1 + i,
        pos: [x, y],
        size: [96, 96],
        color: i === 1 ? INK : [0.85, 0.85, 0.84, 1],
        radius: 3,
        scaleKeys: [K(0, [80, 80]), K(10 + i * 8, [100, 100])],
        op: 70,
      })
    );
  }
  // the lock body, drawn red over the middle block
  layers.push(
    shapeLayer({
      ind: 10,
      pos: [250, 132],
      size: [46, 34],
      color: RED,
      radius: 4,
      scaleKeys: [K(0, [0, 0]), K(34, [0, 0]), K(46, [100, 100])],
      op: 70,
    })
  );
  // the shackle, two thin bars closing over it
  layers.push(
    shapeLayer({
      ind: 11,
      pos: [250, 104],
      size: [30, 6],
      color: RED,
      radius: 3,
      scaleKeys: [K(0, [0, 100]), K(40, [0, 100]), K(52, [100, 100])],
      op: 70,
    })
  );
  // a hash line under the row that draws itself in
  layers.push(
    shapeLayer({
      ind: 12,
      pos: [250, 210],
      size: [320, 6],
      color: INK,
      radius: 3,
      scaleKeys: [K(0, [0, 100]), K(52, [0, 100]), K(68, [100, 100])],
      op: 70,
    })
  );

  fs.writeFileSync(path.join(OUT, 'seal.json'), JSON.stringify(doc(520, 260, 70, layers)));
}

// ------------------------------------------------------------------ 6. vault
// Collateral: value goes into a vault, a loan comes out against it.
// Lottie paints the last item in the array first, so the background goes last.
{
  const layers = [];
  // a deposit coin entering from the left
  layers.push(shapeLayer({ ind: 1, pos: [60, 206], size: [30, 30], color: VIB, radius: 15, op: 80,
    posKeys: [K(0, [60, 206]), K(22, [214, 132])], opKeys: [K(0, 100), K(22, 100), K(30, 0), K(80, 0)] }));
  // a loan coin leaving to the right
  layers.push(shapeLayer({ ind: 2, pos: [214, 132], size: [30, 30], color: RED, radius: 15, op: 80,
    posKeys: [K(0, [214, 132]), K(34, [214, 132]), K(56, [462, 58])], opKeys: [K(0, 0), K(34, 0), K(38, 100), K(80, 100)] }));
  // the handle, which turns once the deposit lands
  layers.push(shapeLayer({ ind: 3, pos: [260, 132], size: [46, 10], color: WHITE, radius: 5, op: 80,
    scaleKeys: [K(0, [100, 100]), K(30, [100, 100]), K(44, [130, 130])] }));
  // the door
  layers.push(shapeLayer({ ind: 4, pos: [260, 132], size: [124, 124], color: INK, radius: 62, op: 80 }));
  // the counter that fills as the position is used
  layers.push(shapeLayer({ ind: 5, pos: [260, 238], size: [300, 8], color: [0.85, 0.85, 0.84, 1], radius: 4, op: 80 }));
  layers.push(shapeLayer({ ind: 6, pos: [110, 238], size: [300, 8], color: VIB, radius: 4, op: 80,
    scaleKeys: [K(0, [0, 100]), K(40, [0, 100]), K(62, [100, 100])] }));
  // the vault body, drawn first so everything sits on it
  layers.push(shapeLayer({ ind: 7, pos: [260, 132], size: [312, 176], color: [0.9, 0.9, 0.89, 1], radius: 8, op: 80, rot: 0 }));

  fs.writeFileSync(path.join(OUT, 'vault.json'), JSON.stringify(doc(520, 268, 80, layers)));
}

// -------------------------------------------------------------------- 7. dvp
// Atomicity: delivery and payment cross in the same instant, or neither moves.
{
  const layers = [];
  const y = 120;
  // delivery: the violet token crosses left to right
  layers.push(shapeLayer({ ind: 1, pos: [110, y], size: [58, 58], color: VIB, radius: 4, op: 70,
    posKeys: [K(0, [110, y]), K(14, [110, y]), K(42, [410, y])] }));
  // payment: the red token crosses right to left at the same time
  layers.push(shapeLayer({ ind: 2, pos: [410, y], size: [58, 58], color: RED, radius: 4, op: 70,
    posKeys: [K(0, [410, y]), K(14, [410, y]), K(42, [110, y])] }));
  // the seal that lands once both have moved
  layers.push(shapeLayer({ ind: 3, pos: [260, y], size: [380, 6], color: INK, radius: 3, op: 70,
    scaleKeys: [K(0, [0, 100]), K(44, [0, 100]), K(58, [100, 100])] }));
  // the block, underneath
  layers.push(shapeLayer({ ind: 4, pos: [260, y], size: [360, 130], color: [0.93, 0.93, 0.92, 1], radius: 4, op: 70,
    scaleKeys: [K(0, [90, 90]), K(10, [100, 100])] }));

  fs.writeFileSync(path.join(OUT, 'dvp.json'), JSON.stringify(doc(520, 240, 70, layers)));
}

// --------------------------------------------------------------- 8. transfer
// A simple transfer: one token leaves one wallet and lands in another, and a
// block seals the move in between.
{
  const layers = [];
  const y = 120;
  // the token, moving from the sender to the receiver
  layers.push(shapeLayer({ ind: 1, pos: [120, y], size: [52, 52], color: VIB, radius: 6, op: 60,
    posKeys: [K(0, [120, y]), K(12, [120, y]), K(40, [400, y])] }));
  // the block that seals it, drawn between the two wallets
  layers.push(shapeLayer({ ind: 2, pos: [260, y], size: [56, 76], color: INK, radius: 3, op: 60,
    scaleKeys: [K(0, [0, 0]), K(38, [0, 0]), K(50, [100, 100])] }));
  // the sender
  layers.push(shapeLayer({ ind: 3, pos: [120, y], size: [96, 96], color: [0.9, 0.9, 0.89, 1], radius: 6, op: 60 }));
  // the receiver
  layers.push(shapeLayer({ ind: 4, pos: [400, y], size: [96, 96], color: [0.9, 0.9, 0.89, 1], radius: 6, op: 60 }));

  fs.writeFileSync(path.join(OUT, 'transfer.json'), JSON.stringify(doc(520, 240, 60, layers)));
}

// ------------------------------------------------------------------- 9. mint
// Act 05: a card is minted. The frame appears, a token lands on it, a seal
// stamps the corner.
{
  const layers = [];
  // the token dropping onto the card
  layers.push(shapeLayer({ ind: 1, pos: [260, 120], size: [44, 44], color: VIB, radius: 6, op: 70,
    posKeys: [K(0, [260, 20]), K(18, [260, 20]), K(32, [260, 128])],
    opKeys: [K(0, 100), K(32, 100), K(38, 0), K(70, 0)] }));
  // the seal stamping the corner
  layers.push(shapeLayer({ ind: 2, pos: [392, 178], size: [44, 44], color: RED, radius: 4, op: 70,
    scaleKeys: [K(0, [0, 0]), K(40, [0, 0]), K(50, [120, 120]), K(58, [100, 100])] }));
  // the metadata line drawing itself under the card
  layers.push(shapeLayer({ ind: 3, pos: [260, 214], size: [380, 6], color: INK, radius: 3, op: 70,
    scaleKeys: [K(0, [0, 100]), K(52, [0, 100]), K(68, [100, 100])] }));
  // the card itself
  layers.push(shapeLayer({ ind: 4, pos: [260, 128], size: [150, 190], color: [0.93, 0.93, 0.92, 1], radius: 6, op: 70,
    scaleKeys: [K(0, [90, 90]), K(10, [100, 100])] }));

  fs.writeFileSync(path.join(OUT, 'mint.json'), JSON.stringify(doc(520, 240, 70, layers)));
}

// ----------------------------------------------------------------- 10. oracle
// Act 06: three feeds price three holdings, the bars settle, a share of the
// fund is issued against the total.
{
  const layers = [];
  const base = 200;
  const bars = [
    { x: 150, h: 120, ind: 1 },
    { x: 260, h: 70, ind: 2 },
    { x: 370, h: 150, ind: 3 },
  ];
  for (const b of bars) {
    layers.push(shapeLayer({ ind: b.ind, pos: [b.x, base - b.h / 2], size: [54, b.h], color: INK, radius: 3, op: 80,
      scaleKeys: [K(0, [100, 0]), K(20, [100, 0]), K(44, [100, 100])] }));
  }
  // the feed pulse above the tallest bar
  layers.push(shapeLayer({ ind: 4, pos: [150, 96], size: [12, 12], color: RED, radius: 6, op: 80,
    opKeys: [K(0, 0), K(30, 0), K(36, 100), K(52, 100), K(58, 0), K(80, 0)] }));
  // the share line under the bars
  layers.push(shapeLayer({ ind: 5, pos: [260, 214], size: [300, 6], color: VIB, radius: 3, op: 80,
    scaleKeys: [K(0, [0, 100]), K(50, [0, 100]), K(66, [100, 100])] }));

  fs.writeFileSync(path.join(OUT, 'oracle.json'), JSON.stringify(doc(520, 240, 80, layers)));
}

// ----------------------------------------------------------------- 11. answer
// Act 07: four options, one is picked, the answer is signed.
// Lottie paints the last item first, so the pick goes before the bars.
{
  const layers = [];
  const y0 = 40;
  // the pick, filling the second option
  layers.push(shapeLayer({ ind: 1, pos: [260, y0 + 40], size: [420, 22], color: RED, radius: 3, op: 70,
    opKeys: [K(0, 0), K(16, 0), K(24, 100), K(80, 100)] }));
  for (let i = 0; i < 4; i++) {
    // all four are drawn; the pick sits above the second one
    layers.push(shapeLayer({ ind: 2 + i, pos: [260, y0 + i * 40], size: [420, 22], color: [0.87, 0.87, 0.86, 1], radius: 3, op: 70 }));
  }
  // the signature line
  layers.push(shapeLayer({ ind: 7, pos: [260, 214], size: [420, 4], color: INK, radius: 2, op: 70,
    scaleKeys: [K(0, [0, 100]), K(30, [0, 100]), K(46, [100, 100])] }));

  fs.writeFileSync(path.join(OUT, 'answer.json'), JSON.stringify(doc(520, 240, 80, layers)));
}
