# DLT Lab

A thirty-minute blockchain lab for a room of two hundred students, run live on the Sepolia testnet. Students open one page, get a wallet in one click, and work through eight slides in which every action is a real transaction: splitting an asset, borrowing against collateral, swapping on a pool, auditing the chain, deploying a token, minting a trading card, buying into an oracle-priced fund, and answering ten questions on chain.

Live: https://dlt-lab.academy and https://dlt.kameloso.com

![Act 06](docs/act-06-stocks.png)

## What is in the deck

| Slide | Act | What the room does |
|---|---|---|
| 01 | How a block works | A three block chain in the page: real SHA-256, a nonce that has to be mined, a tamper button that breaks every link after it |
| 02 | Simple transfer | Sends a token to the person next to them, by address or QR, and watches the claim move |
| 03 | Collateral | Deposits VIB, borrows USDL against it, reads the LTV gauge, then repays and gets the collateral back |
| 04 | Settlement | Swaps on a constant-product pool, watches the reserves move |
| 05 | Auditability | Reads the contract addresses and the wallet's whole history, checks it on Etherscan |
| 06 | Your turn | Deploys a token through the Token Factory, mints a trading card with on-chain metadata |
| 07 | Tokenised equities | Mints mock stocks priced by oracle feeds, deposits them into an ETF, sees shares reprice |
| 08 | The quiz | Ten questions, each answer signed by the student and recorded by a contract |
| 09 | Close | Summary |

Every act carries a guided tutorial that highlights each control, and each act ends with the wallet's own transaction table: transfers in Act 01, deposits, borrows and repayments in Act 02, swaps in Act 03, stock and fund activity in Act 06. Each row names the amount, the token and the counterparty. Act 04 carries the full audit table, with every hash linked to Etherscan.

## Architecture

```
contracts/            Foundry project, Solidity 0.8.24, via_ir
  src/                TokenFactory, VibraniumLending, Pool, SwissPunks, EtfVault, LabQuiz, LabCards
  test/               Forge tests for lending, pool, ETF, quiz
server/               Node 20+, no framework, viem only
  src/chain.mjs       clients, ABIs, nonce-serialised relayer, pinned gas price
  src/session.mjs     players, guest wallets, pool warming, acts, report
  src/index.mjs       HTTP routes, SSE, static files
  src/cardart.mjs     draws a card SVG from its metadata
  public/             the deck (try.html), flow.js scenes, stats page, assets
  scripts/            deploy, verify, load test, swarm, probes
  data/               questions and card presets
```

There is no database. Session state lives in `server/data/state.json`, wallets are burners generated on the server, and the chain is the source of truth for balances, loans, pools, the fund and quiz answers.

### Wallet model

The server holds each guest's key. A student clicks once, the server generates a key, funds it with a little Sepolia ETH plus 100 VIB and 100 USDL, and signs every action for them. Act 07 is the exception: the browser receives the burner key and signs the quiz transaction itself, so the student is the one producing the signature.

This is a classroom trade-off, not a custody product. The key is a burner, it holds nothing of value, and the page says so.

### Relayer

All relayer transactions go through one serialised queue with node-synced nonces and a pinned gas price (`RELAY_GAS_PRICE`, default 0.3 gwei). The public Sepolia endpoints sit at around 15 wei base fee, accept transactions at that price and then drop them, which cost a full day of debugging. Do not remove the pin without testing that mints actually land.

## Running it

```bash
cd server
cp .env.example .env        # fill in RPC_URL, RELAYER_KEY, ADMIN_TOKEN, contract addresses
pnpm install
pnpm start                  # http://localhost:3001
```

```bash
cd contracts
forge build
forge test
```

Deployment scripts live in `server/scripts/deploy*.mjs` and append the resulting addresses to `.env`.

## The current Sepolia deployment

| Contract | Address |
|---|---|
| VIB | `0x721fda53ff316ae4a5e43a56ff4cd3d7a10dbd93` |
| USDL | `0x6573f8a776c26996f5a6f2fb47ad425fc4de07cc` |
| VIB/USDL pool | `0x21275bb5a29d1c82aaa6985773a0d67dbb676190` |
| VibraniumLending | `0xde3185a32c6c9277456ae5b1667a7b3488c58dd6` |
| LabQuiz | `0xb6eb1b3ee974ccb37532599be60a5a3e2fd6ebf3` |
| EtfVault | `0x0d64f3e1c2caa67a7f69891afee30a1f542dfe6d` |
| LabCards | `0x870124c0b419be6a9ad93a397c5cb872660b596c` |

## Testing

```bash
forge test                                   # contracts
cd server && pnpm test                       # unit tests, no network needed
cd server && pnpm test:live                  # one test per act, moves real tokens
node scripts/verify.mjs                      # end-to-end checks against a live server
node scripts/dynamic-check.mjs               # 12 checks: is the demo driven by live data
node scripts/tour-audit.mjs                  # every control covered by a tutorial step
node scripts/tour-validate.mjs               # every tutorial step resolves on screen
node scripts/swarm.mjs                       # N concurrent wallets, latency and errors
```

`pnpm test` covers the pure logic: amount parsing, quiz scoring from on-chain picks, gas and value aggregation, card field clamping, the SVG renderer, and the ten card and ten question presets. It runs in about a hundred milliseconds and needs no chain.

`pnpm test:live` walks one act at a time against a running deployment. Every assertion is on state the server reads back from the chain, so a transaction that is accepted and never mined fails the test rather than passing on a 200 response.

`swarm.mjs` is the load harness. `BASE=... N=100 node scripts/swarm.mjs` opens a hundred sessions concurrently and fires every wallet at once. It is honest about failures, which is how the dropped-transaction problem was found.

## Known limitations

- Mock stock feeds are ours. They restamp themselves every six hours, but they are not real equities, because Sepolia has none.
- Card artwork is an abstract shape drawn from the type, not an illustration.
- Wallet creation costs three relayer transactions per student, so a room of two hundred needs the pool warmed in advance (`POST /api/admin/warm`).
- The public RPC endpoints are the weak point under load. A dedicated provider is required for a large session.
- Nothing is verified on Etherscan yet.

## Contributing

Issues are open for the gaps above. Branch, keep the Swiss grid and the single red accent, and run the four test scripts before opening a pull request.

## Licence

MIT.
