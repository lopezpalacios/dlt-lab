// Fund every seat with gas before the session, so the live claim is one
// batched airdrop instead of 200 individual transfers.
import fs from 'node:fs';
import { pub, fundEth, RELAYER } from '../src/chain.mjs';

const seats = JSON.parse(fs.readFileSync('seats.json', 'utf8'));
const amount = BigInt(process.env.LAB_FUND_WEI || '500000000000000');
const list = Object.values(seats);

let skipped = 0;
let sent = 0;
const t0 = Date.now();

for (const s of list) {
  const bal = await pub.getBalance({ address: s.address });
  if (bal >= amount) { skipped++; continue; }
  await fundEth(s.address, amount - bal);
  sent++;
  if (sent % 10 === 0) console.log(`  broadcast ${sent}, ${Math.round((Date.now() - t0) / 1000)}s`);
}

// give the queue a moment, then check balances rather than waiting per tx
await new Promise((r) => setTimeout(r, 15000));
let ok = 0;
for (const s of list) {
  if ((await pub.getBalance({ address: s.address })) >= amount) ok++;
}
const relayer = await pub.getBalance({ address: RELAYER });
console.log(`\n${list.length} seats · ${ok} funded · ${sent} sent · ${skipped} skipped`);
console.log(`relayer left: ${(Number(relayer) / 1e18).toFixed(4)} ETH`);
