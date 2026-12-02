# Moving the lab to another chain

The deck reads its explorer and its chain id from the environment, so a move is
configuration plus a fresh deployment. This is the sequence used for Sepolia,
and the one to follow for Arbitrum Sepolia.

## 1. Point the server at the new chain

```
CHAIN_ID=421614
RPC_URL=https://sepolia-rollup.arbitrum.io/rpc
EXPLORER=https://sepolia.arbiscan.io
```

Every `etherscan.io` link in the deck is now `${EXPLORER}`, taken from
`/api/vib/state`, so no file needs editing for the explorer.

## 2. Fund the relayer

The relayer pays for wallet creation. Its balance does not follow it across
chains. Fund the address in `RELAYER_ADDRESS` with about 0.01 ETH of the new
chain's test currency.

## 3. Deploy

```
node scripts/deploy-vib.mjs     # VIB, USDL, the pool, the lending contract
node scripts/deploy-quiz.mjs    # LabQuiz
node scripts/deploy-cards.mjs   # LabCards
node scripts/deploy-etf.mjs     # five mock tickers, five feeds, the vault
```

Each script appends its addresses to `.env`. Deploy the punks and the token
factory with `scripts/deploy.mjs` if the deck still points at them.

## 4. Verify before switching the URL

```
LIVE=1 BASE=https://your-new-host node --test test/acts.test.mjs
```

Seven acts, asserting on balances and scores rather than HTTP status. If any
act fails, fix it before the room sees the deck.

## 5. Switch

Point the tunnel or the DNS at the new deployment and restart. Keep the old
one serving until the suite is green.

## What changes on Arbitrum Sepolia

- Blocks are about 0.25 seconds, so a first swap drops from roughly 35 seconds
  to under 3, and wallet creation from a minute to a couple of seconds.
- The pinned relayer gas price (`RELAY_GAS_PRICE`, 0.3 gwei) was measured on
  Sepolia. Re-measure it: the L2 fee is tiny but the L1 data fee dominates.
- The Chainlink ETH/USD feed has a different address on Arbitrum, or the report
  can drop that figure.
