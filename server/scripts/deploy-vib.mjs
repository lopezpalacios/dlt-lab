import fs from 'node:fs';
import path from 'node:path';
import { pub, relayer, RELAYER, TOKENS, POOLS, abi, chain } from '../src/chain.mjs';
import { parseEther, toEventSelector } from 'viem';

const ART = path.resolve('../contracts/out');
const FILES = { LabToken: 'TokenFactory.sol', Pool: 'AMM.sol', VibraniumLending: 'VibraniumLending.sol' };
const art = (name) => JSON.parse(fs.readFileSync(path.join(ART, FILES[name] || name + '.sol', name + '.json'), 'utf8'));

async function deploy(name, args) {
  const a = art(name);
  const h = await relayer.deployContract({ abi: a.abi, bytecode: a.bytecode.object, args, chain });
  const r = await pub.waitForTransactionReceipt({ hash: h });
  console.log(name, r.contractAddress);
  return r.contractAddress;
}

const vib = await deploy('LabToken', ['Wolfsberg', 'WBG', parseEther('1000000'), RELAYER]);
const usdl = await deploy('LabToken', ['Wakandan Dollar', 'USDL', parseEther('1000000'), RELAYER]);

const salt = '0x' + '76'.repeat(32);
const h = await relayer.writeContract({
  address: POOLS, abi: abi.factory, functionName: 'createPool',
  args: [vib, usdl, salt], chain,
});
const rc = await pub.waitForTransactionReceipt({ hash: h });
const topic = toEventSelector('PoolCreated(address,address,address,bytes32)');
const log = rc.logs.find((l) => l.topics[0] === topic && l.address.toLowerCase() === POOLS.toLowerCase());
const pool = '0x' + log.topics[1].slice(26);
console.log('pool', pool);

const tok = art('LabToken').abi;
await pub.waitForTransactionReceipt({ hash: await relayer.writeContract({ address: vib, abi: tok, functionName: 'approve', args: [pool, parseEther('1000000')], chain }) });
await pub.waitForTransactionReceipt({ hash: await relayer.writeContract({ address: usdl, abi: tok, functionName: 'approve', args: [pool, parseEther('1000000')], chain }) });

const poolAbi = art('Pool').abi;
await pub.waitForTransactionReceipt({ hash: await relayer.writeContract({ address: pool, abi: poolAbi, functionName: 'addLiquidity', args: [parseEther('10000'), parseEther('20000')], chain }) });
console.log('liquidity 10k VIB / 20k USDL');

const lending = await deploy('VibraniumLending', [vib, usdl, pool]);
await pub.waitForTransactionReceipt({ hash: await relayer.writeContract({ address: usdl, abi: tok, functionName: 'transfer', args: [lending, parseEther('100000')], chain }) });
console.log('lending funded with 100k USDL');

const env = `\nVIB=${vib}\nUSDL=${usdl}\nVIB_POOL=${pool}\nLENDING=${lending}\n`;
fs.appendFileSync(path.resolve(process.env.ENV_FILE || '.env'), env);
console.log(env);
