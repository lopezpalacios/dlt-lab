# DLT Lab

A thirty-minute blockchain lab for a room of two hundred students. Students open
one page, get a wallet in one click, and work through eleven slides where every
action is a real transaction on **Arbitrum Sepolia**: they mine a block, transfer
a token, borrow against collateral, swap on a pool, audit the chain, deploy a
token, mint a trading card with on-chain metadata, and answer three questions
whose answers land on chain.

Live: <https://dlt-lab.academy> and <https://dlt.kameloso.com>

MIT licensed. Sources and further reading: [CREDITS.md](CREDITS.md).

![Act 01](docs/act-01.png)

## What is in the deck

| Slide | Act | What the room does |
|---|---|---|
| 00 | Four properties | Fractionality, atomicity, auditability, immutability, one animated tile each |
| 01 | Press start | A disclaimer, then a burner wallet with 100 WBG and 100 USDL |
| 02 | How a block works | A single block with an editable nonce and data, and a three block chain with a real SHA-256, Merkle roots, per block mining, and a tamper button that breaks every link after it |
| 03 | Simple transfer | Sends a token to the person next to them and watches the claim move |
| 04 | Collateral | Deposits WBG, borrows USDL against it, reads the LTV gauge, repays and gets the collateral back |
| 05 | Settlement | Swaps on a constant-product pool, watches the reserves move |
| 06 | Auditability | Reads the contract addresses and the wallet's whole history, checks each hash on Arbiscan |
| 07 | Your turn | Deploys a token through the Token Factory, mints a trading card with on-chain metadata |
| 04 | Check 1 | What is the total supply of bitcoin |
| 07 | Check 2 | How much electricity proof of work consumes |
| 10 | Check 3 | Who founded Ethereum |

The three checks are salted between the acts rather than saved for the end.
Each answer is signed in the browser, recorded by `LabQuiz`, and then read back
from the contract by the **don't trust, verify** line on the same slide.

Every act has a guided tutorial that highlights its controls, and each act ends
with the wallet's own transaction table: amount, token, counterparty, block and
hash, linked to the explorer.

## How it works

- **Wallets are burners, created server side.** One click, no extension, no seed
  phrase to write down. The key lives in server memory for the session, which is
  why the intro says plainly that this is not a secure wallet.
- **The relayer funds each wallet** with a little ETH for gas, and every student
  action is signed by the student's own key.
- **Actions are fire and forget.** The server broadcasts, records the row as
  pending, and a background queue confirms it. The page polls.
- **The quiz signs in the browser.** The account is derived from the key with
  viem, the answer is signed locally, and the server only relays the raw
  transaction, so the key never has to leave the page for that act.

## Architecture

```
contracts/            Foundry project, Solidity 0.8.24, via_ir
  src/                TokenFactory, VibraniumLending, Pool, SwissPunks, EtfVault, LabQuiz, LabCards
  test/               Forge tests for lending, pool, ETF, quiz
server/               Node 20+, no framework, viem only
  src/chain.mjs       clients, ABIs, nonce-serialised relayer, pinned gas price
  src/session.mjs     players, guest wallets, acts, report
  src/index.mjs       HTTP routes, SSE, static files
  src/cardart.mjs     draws a card SVG from its metadata
  src/logic.mjs       pure helpers, unit tested
  public/             the deck (try.html), styles, assets
  scripts/            deploy, verify, probes
  data/               quiz questions, card presets
docs/                 screenshots and the deployment runbook
```

## Running it

You need Node 20+, Foundry, and RPC access to Arbitrum Sepolia. No API keys.

```bash
# contracts
cd contracts && forge build && forge test

# server
cd server
cp .env.example .env      # fill RPC_URL, RELAYER_KEY, and the deployed addresses
node --env-file=.env src/index.mjs
```

Deploy a fresh stack to a testnet:

```bash
cd server
node --env-file=.env scripts/deploy.mjs        # factory, pool factory, punks, gas fund
node --env-file=.env scripts/deploy-vib.mjs    # asset token, USDL, pool, lending
node --env-file=.env scripts/deploy-quiz.mjs
node --env-file=.env scripts/deploy-cards.mjs
node --env-file=.env scripts/deploy-etf.mjs
```

Each script appends the addresses it deployed to `.env`, or to `$ENV_FILE` if
you set one, so you can deploy a second stack without touching the live config.

## Tests

```bash
cd server && npm test                  # unit tests, no network
cd server && LIVE=1 npm run test:acts  # the seven acts against a running server
cd contracts && forge test              # contracts
```

The live suite walks the same endpoints the browser uses and checks that every
act produced a confirmed transaction. It needs a funded relayer and takes about
two and a half minutes.

## Honest caveats

- **Testnet only.** WBG and USDL have no value and no backing.
- **The operator can see every key.** Wallets are created server side so that a
  room of two hundred does not need two hundred extensions. That trade is fine
  for a class and wrong for anything else.
- **The quiz grades off chain.** The contract stores choices, not correctness,
  so the record is verifiable but the score is not. The deck says so.
- **The chart on the report page is a ledger, not a market.** It counts what the
  room did.
- **Gas constants are pinned.** Arbitrum's base fee moves, and the pinned values
  in `.env` may need raising if the network gets busy.

## Credits

Everything this lab teaches is borrowed. See [CREDITS.md](CREDITS.md) for the
demo it is modelled on, the sources behind each quiz answer, and the stack it
runs on.

## License

MIT, see [LICENSE](LICENSE).
