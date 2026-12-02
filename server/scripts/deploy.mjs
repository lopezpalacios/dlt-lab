import fs from 'node:fs';
import path from 'node:path';
import { createPublicClient, createWalletClient, http, defineChain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const ENV = path.resolve(process.env.ENV_FILE || '.env');
const ART = path.resolve('../contracts/out');
const RPC = process.env.RPC_URL;
const PK = process.env.RELAYER_KEY;

if (!RPC || !PK) {
  console.error('need RPC_URL and RELAYER_KEY in .env');
  process.exit(1);
}

const artifact = (name) => {
  let f = path.join(ART, `${name}.sol`, `${name}.json`);
  if (!fs.existsSync(f)) {
    // contracts can live in another file (LabToken in TokenFactory.sol)
    const hit = fs.existsSync(ART)
      ? fs.readdirSync(ART).map((d) => path.join(ART, d, `${name}.json`)).find((x) => fs.existsSync(x))
      : null;
    if (hit) f = hit;
  }
  if (!fs.existsSync(f)) {
    console.error(`missing ${f} — run: cd ../contracts && forge build`);
    process.exit(1);
  }
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  return { abi: j.abi, bytecode: j.bytecode.object };
};

const account = privateKeyToAccount(PK);
const chain = defineChain({
  id: Number(process.env.CHAIN_ID || 11155111),
  name: 'lab',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: RPC } },
});
const pub = createPublicClient({ chain, transport: http(RPC) });
const wallet = createWalletClient({ chain, account, transport: http(RPC) });

let nonce = null;
const n = async () => {
  if (nonce === null) nonce = await pub.getTransactionCount({ address: account.address, blockTag: 'pending' });
  return nonce++;
};

async function deploy(name, args = []) {
  const { abi, bytecode } = artifact(name);
  const hash = await wallet.deployContract({ abi, bytecode, args, nonce: await n() });
  const rc = await pub.waitForTransactionReceipt({ hash });
  if (!rc.contractAddress) throw new Error(`${name} deploy failed`);
  console.log(`  ${name.padEnd(14)} ${rc.contractAddress}`);
  return rc.contractAddress;
}

async function call(address, abi, functionName, args) {
  const hash = await wallet.writeContract({ address, abi, functionName, args, nonce: await n() });
  const rc = await pub.waitForTransactionReceipt({ hash });
  if (rc.status !== 'success') throw new Error(`${functionName} reverted (${hash})`);
  return rc;
}

function writeEnv(pairs) {
  const lines = fs.existsSync(ENV) ? fs.readFileSync(ENV, 'utf8').split('\n') : [];
  for (const [k, v] of Object.entries(pairs)) {
    const i = lines.findIndex((l) => l.startsWith(`${k}=`));
    if (i >= 0) lines[i] = `${k}=${v}`;
    else lines.push(`${k}=${v}`);
  }
  fs.writeFileSync(ENV, lines.join('\n') + '\n');
}

const tokArt = artifact('LabToken');
const punkArt = artifact('SwissPunks');
const facArt = artifact('TokenFactory');
const ammArt = artifact('PoolFactory');
const poolArt = artifact('Pool');

const E = (x) => BigInt(Math.round(x)) * 10n ** 18n;

console.log(`\ndeploying to ${chain.id} from ${account.address}`);

const lab = await deploy('LabToken', ['Lab', 'LAB', E(20_000_000), account.address]);
const swiss = await deploy('LabToken', ['Swiss', 'SWISS', E(20_000_000), account.address]);
const seed = '0x' + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
const punks = await deploy('SwissPunks', [seed]);
const tokens = await deploy('TokenFactory');
const pools = await deploy('PoolFactory');
const gasFund = await deploy('GasFund', [10n ** 16n]); // 0.01 ETH goal

// two markets for the same pair is the whole game
await call(pools, ammArt.abi, 'createPool', [lab, swiss, '0x' + '11'.repeat(32)]);
await call(pools, ammArt.abi, 'createPool', [lab, swiss, '0x' + '22'.repeat(32)]);
const poolA = await pub.readContract({ address: pools, abi: ammArt.abi, functionName: 'allPools', args: [0n] });
const poolB = await pub.readContract({ address: pools, abi: ammArt.abi, functionName: 'allPools', args: [1n] });

for (const [pool, l, s] of [
  [poolA, E(500_000), E(500_000)],
  [poolB, E(500_000), E(650_000)],
]) {
  await call(lab, tokArt.abi, 'approve', [pool, E(1_000_000)]);
  await call(swiss, tokArt.abi, 'approve', [pool, E(1_000_000)]);
  await call(pool, poolArt.abi, 'addLiquidity', [l, s]);
}

const price = async (p) => Number(await pub.readContract({ address: p, abi: poolArt.abi, functionName: 'price0' })) / 1e18;
console.log(`  pool A ${poolA}  ${await price(poolA)} SWISS per LAB`);
console.log(`  pool B ${poolB}  ${await price(poolB)} SWISS per LAB`);

writeEnv({
  LAB_ADDRESS: lab,
  SWISS_ADDRESS: swiss,
  PUNKS_ADDRESS: punks,
  TOKENS_ADDRESS: tokens,
  POOLS_ADDRESS: pools,
  POOL_A: poolA,
  POOL_B: poolB,
  GASFUND_ADDRESS: gasFund,
});

if (!process.env.ENV_FILE) fs.rmSync(path.resolve('data/state.json'), { force: true }); // never wipe the live room when deploying elsewhere
console.log('\n.env written, state cleared\n');
