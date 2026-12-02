import fs from 'node:fs';
import path from 'node:path';
import { pub, relayer, RELAYER, chain } from '../src/chain.mjs';
import { parseEther } from 'viem';

const ART = path.resolve('../contracts/out');
const FILES = { LabToken: 'TokenFactory.sol', EtfVault: 'EtfVault.sol', MockAggregator: 'EtfVault.sol' };
const art = (n) => JSON.parse(fs.readFileSync(path.join(ART, FILES[n], n + '.json'), 'utf8'));

async function deploy(name, args) {
  const a = art(name);
  const h = await relayer.deployContract({ abi: a.abi, bytecode: a.bytecode.object, args, chain });
  const r = await pub.waitForTransactionReceipt({ hash: h });
  return r.contractAddress;
}

// mock tickers that sound like the real ones, never the real ones
const STOCKS = [
  ['PVIDIA', 900],
  ['NOOTROPIC', 150],
  ['OPENPI', 120],
  ['MATE', 400],
  ['CHIPZ', 75],
];

const out = {};
for (const [sym, usd] of STOCKS) {
  const tok = await deploy('LabToken', [sym, sym, parseEther('1000000'), RELAYER]);
  const feed = await deploy('MockAggregator', [8, BigInt(Math.round(usd * 1e8))]);
  out[sym] = { token: tok, feed };
  console.log(sym, tok, 'feed', feed);
}

const fund = await deploy('EtfVault', ['Lab Tech ETF', 'LABT']);
console.log('vault', fund);
const vaultAbi = art('EtfVault').abi;
for (const sym of Object.keys(out)) {
  const h = await relayer.writeContract({ address: fund, abi: vaultAbi, functionName: 'addHolding', args: [out[sym].token, out[sym].feed], chain });
  await pub.waitForTransactionReceipt({ hash: h });
}
console.log('holdings added:', Object.keys(out).length);

const env = `\nETF=${fund}\nSTOCKS=${JSON.stringify(out)}\n`;
fs.appendFileSync(path.resolve(process.env.ENV_FILE || '.env'), env);
console.log(env.slice(0, 200));
