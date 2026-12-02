import fs from 'node:fs';
import path from 'node:path';
import { pub, relayer, chain } from '../src/chain.mjs';
const art = JSON.parse(fs.readFileSync(path.resolve('../contracts/out/LabCards.sol/LabCards.json'), 'utf8'));
const h = await relayer.deployContract({ abi: art.abi, bytecode: art.bytecode.object, args: [], chain });
const r = await pub.waitForTransactionReceipt({ hash: h });
console.log('cards', r.contractAddress);
fs.appendFileSync(path.resolve(process.env.ENV_FILE || '.env'), `\nCARDS=${r.contractAddress}\n`);
