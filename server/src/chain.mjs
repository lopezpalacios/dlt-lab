import { createPublicClient, createWalletClient, http, defineChain, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const need = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`missing env ${k}`);
  return v;
};

export const CHAIN_ID = Number(process.env.CHAIN_ID || 11155111);
export const RPC_URL = need('RPC_URL');
export const LAB = need('LAB_ADDRESS');
export const SWISS = need('SWISS_ADDRESS');
export const PUNKS = need('PUNKS_ADDRESS');
export const TOKENS = need('TOKENS_ADDRESS');
export const POOLS = need('POOLS_ADDRESS');
export const POOL_A = need('POOL_A');
export const POOL_B = need('POOL_B');
export const GASFUND = need('GASFUND_ADDRESS');
// Sepolia ETH/USD, a real Chainlink feed, used only to price the session's gas
export const QUIZ = process.env.QUIZ || '';
export const CARDS = process.env.CARDS || '';
export const ETH_USD = '0x694AA1769357215DE4FAC081bf1f309aDC325306';

export const chain = defineChain({
  id: CHAIN_ID,
  name: 'lab',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: RPC_URL } },
});

export const pub = createPublicClient({ chain, transport: http(RPC_URL, { timeout: 30_000, retryCount: 4, retryDelay: 700 }) });

const relayerAccount = privateKeyToAccount(need('RELAYER_KEY'));
export const RELAYER = relayerAccount.address;
export const relayer = createWalletClient({ chain, account: relayerAccount, transport: http(RPC_URL, { timeout: 30_000, retryCount: 4, retryDelay: 700 }) });

// Serialised send queue. Each send reads the pending nonce fresh and waits
// for the previous one to be broadcast, so two students claiming at the same
// moment can never collide on a nonce.
// One sender, so nonces are serialised and synced with the node. A local
// counter looked faster but handed out nonces the node dropped, which is worse
// than a few hundred milliseconds per send.
let queue = Promise.resolve();
let lastNonce = -1;

async function enqueue(fn) {
  const run = async () => {
    const pending = await pub.getTransactionCount({ address: RELAYER, blockTag: 'pending' });
    const nonce = Math.max(pending, lastNonce + 1);
    lastNonce = nonce;
    return fn(nonce);
  };
  const p = queue.then(run, run);
  queue = p.then(() => undefined, () => undefined);
  return p;
}

// Sepolia's base fee sits around 15 wei, and a node will accept a transaction
// at that price and then never include it. Pin a fee that is small in absolute
// terms but far above the base, so the mempool cannot drop it.
const RELAY_GAS_PRICE = BigInt(process.env.RELAY_GAS_PRICE || '100000000'); // 0.1 gwei

const GAS_FLOOR = BigInt(process.env.GAS_FLOOR || '0');

export function sendRelayer(address, abi, functionName, args) {
  const gas = GAS_FLOOR > 0n ? { gas: GAS_FLOOR } : {};
  return enqueue((nonce) => relayer.writeContract({ address, abi, functionName, args, nonce, gasPrice: RELAY_GAS_PRICE, ...gas }));
}

export function fundEth(to, value) {
  // Arbitrum rejects a plain transfer at the 21000 intrinsic estimate with
    // "intrinsic gas too low", because the L1 data cost is charged on top
    return enqueue((nonce) => relayer.sendTransaction({ to, value, nonce, gas: 120000n, gasPrice: RELAY_GAS_PRICE }));
}

export function walletFor(pk) {
  const account = privateKeyToAccount(pk);
  return { account, client: createWalletClient({ chain, account, transport: http(RPC_URL, { timeout: 30_000, retryCount: 4, retryDelay: 700 }) }) };
}

export const wait = (hash) => pub.waitForTransactionReceipt({ hash, timeout: 180_000 });

export const abi = {
  token: parseAbi([
    'function transfer(address,uint256) returns (bool)',
    'function approve(address,uint256) returns (bool)',
    'function balanceOf(address) view returns (uint256)',
    'function airdrop(address[],uint256)',
    'function allowance(address,address) view returns (uint256)',
    'function symbol() view returns (string)',
    'function name() view returns (string)',
    'function totalSupply() view returns (uint256)',
    'function creator() view returns (address)',
  ]),
  punks: parseAbi([
    'function mint(address) returns (uint256)',
    'function mintBatch(address[])',
    'function mintGolden(address) returns (uint256)',
    'function tokenURI(uint256) view returns (string)',
    'function traits(uint256) view returns (uint8 bg, uint8 hat, uint8 face, uint8 item, uint8 coat)',
    'function balanceOf(address) view returns (uint256)',
    'function ownerOf(uint256) view returns (address)',
    'function minted() view returns (uint256)',
  ]),
  pool: parseAbi([
    'function token0() view returns (address)',
    'function token1() view returns (address)',
    'function price0() view returns (uint256)',
    'function price1() view returns (uint256)',
  ]),
  lending: parseAbi([
    'function deposit(uint256 grams)',
    'function withdraw(uint256 grams)',
    'function borrow(uint256 amount)',
    'function repay(uint256 amount)',
    'function liquidate(address user) returns (uint256)',
    'function collateral(address) view returns (uint256)',
    'function debt(address) view returns (uint256)',
    'function ltv(address) view returns (uint256)',
    'function pricePerGram() view returns (uint256)',
  ]),
  erc20: parseAbi([
    'event Transfer(address indexed from, address indexed to, uint256 value)',
  ]),
  cards: parseAbi([
    'function mint((string name,string kind,string stage,string evolvesFrom,uint16 hp,string typeName,string power,string powerText,string attack,string attackText,uint16 damage,string weakness,string resistance,uint8 retreat,string flavour,string illustrator,uint16 number,uint16 total) c) returns (uint256)',
    'function card(uint256 id) view returns ((string name,string kind,string stage,string evolvesFrom,uint16 hp,string typeName,string power,string powerText,string attack,string attackText,uint16 damage,string weakness,string resistance,uint8 retreat,string flavour,string illustrator,uint16 number,uint16 total))',
    'function total() view returns (uint256)',
    'function ownedBy(address who) view returns (uint256[])',
  ]),
  quiz: parseAbi([
    'function submit(uint8 qid, uint8 pick)',
    'function answerFor(address who, uint8 qid) view returns (uint8)',
    'function answered(address who) view returns (uint8)',
  ]),
  etf: parseAbi([
    'function nav() view returns (uint256)',
    'function sharePrice() view returns (uint256)',
    'function totalSupply() view returns (uint256)',
    'function balanceOf(address) view returns (uint256)',
    'function holdingCount() view returns (uint256)',
    'function priceOf(uint256) view returns (uint256)',
    'function subscribe(uint256 amountEach) returns (uint256)',
    'function redeem(uint256 shares) returns (uint256)',
  ]),
  feed: parseAbi(['function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)']),
  aggregator: parseAbi([
    'function setPrice(int256 next)',
    'function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)',
  ]),
  poolSwap: parseAbi([
    'function token0() view returns (address)',
    'function token1() view returns (address)',
    'function reserve0() view returns (uint256)',
    'function reserve1() view returns (uint256)',
    'function price0() view returns (uint256)',
    'function price1() view returns (uint256)',
    'function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) view returns (uint256)',
    'function swap(address tokenIn, uint256 amountIn, uint256 minOut) returns (uint256)',
  ]),
  factory: parseAbi([
    'function createToken(string,string,uint256) returns (address)',
    'function count() view returns (uint256)',
    'function tokens(uint256) view returns (address)',
    'function byCreator(address,uint256) view returns (address)',
    'function createPool(address a, address b, bytes32 salt) returns (address)',
    'event PoolCreated(address indexed pool, address indexed token0, address indexed token1, bytes32 salt)',
  ]),
  pools: parseAbi([
    'function createPool(address,address,bytes32) returns (address)',
    'function allPools(uint256) view returns (address)',
    'function count() view returns (uint256)',
  ]),
  gas: parseAbi([
    'function contribute() payable',
    'function withdraw()',
    'function goal() view returns (uint256)',
    'function raised() view returns (uint256)',
    'function backers() view returns (uint256)',
    'function funded() view returns (bool)',
    'function tokenURI(uint256) view returns (string)',
  ]),
  pool: parseAbi([
    'function addLiquidity(uint256,uint256) returns (uint256)',
    'function removeLiquidity(uint256) returns (uint256,uint256)',
    'function swap(address,uint256,uint256) returns (uint256)',
    'function getAmountOut(uint256,uint256,uint256) view returns (uint256)',
    'function reserve0() view returns (uint256)',
    'function reserve1() view returns (uint256)',
    'function price0() view returns (uint256)',
    'function price1() view returns (uint256)',
    'function token0() view returns (address)',
    'function token1() view returns (address)',
    'function totalSupply() view returns (uint256)',
    'function creator() view returns (address)',
    'function balanceOf(address) view returns (uint256)',
  ]),
};
