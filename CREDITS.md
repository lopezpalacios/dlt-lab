# Credits and sources

Everything this lab teaches is borrowed. These are the places it came from,
listed so a reader can check any claim in the deck against the original.

## The first act

- **Blockchain demo by Anders Brownworth**, the block, nonce, hash and chain
  view that Act 01 is modelled on: <https://andersbrownworth.com/blockchain/>
  The source of that demo: <https://github.com/anders94/blockchain-demo>
- **Merkle trees**, the construction behind the root each block commits to:
  <https://en.wikipedia.org/wiki/Merkle_tree>

## Bitcoin

- **Supply cap, 21 million and the halving schedule**:
  <https://www.bitcoin.com/get-started/what-is-bitcoin/>
  and the original paper: <https://bitcoin.org/bitcoin.pdf>
- **Electricity consumption, about 150 TWh a year**, the figure behind quiz
  question two: Cambridge Centre for Alternative Finance, Cambridge Bitcoin
  Electricity Consumption Index, <https://ccaf.io/cbnsi/cbeci>
  Note that this is an estimate with a range, not a measurement.
- **Circulating supply, about 19.8 million**:
  <https://www.blockchain.com/explorer/charts/total-bitcoins>

## Ethereum

- **Vitalik Buterin and the co-founders**, the answer to quiz question three:
  <https://ethereum.org/en/history/>
- **The Ethereum whitepaper**:
  <https://ethereum.org/en/whitepaper/>

## The stack

- **Arbitrum**, the chain this deployment runs on. Contract addresses for the
  L1 inbox and gateway came from
  <https://docs.arbitrum.io/build-decentralized-apps/reference/useful-addresses>
  and the bridge itself is documented at <https://bridge.arbitrum.io/>
- **viem**, every transaction on the server and the signing in the browser:
  <https://viem.sh/>
- **Foundry**, the contract toolchain: <https://book.getfoundry.sh/>
- **Solidity**: <https://docs.soliditylang.org/>
- **Node.js**: <https://nodejs.org/>
- **Playwright**, used by the browser checks: <https://playwright.dev/>

## The plumbing

- **Cloudflare Tunnel**, how both domains reach a machine that has no public
  IP: <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/>
- **Cloudflare Rules**, the redirect from `www` to the apex:
  <https://developers.cloudflare.com/rules/>
- **Namecheap**, the registrar that delegates the domain:
  <https://www.namecheap.com/support/knowledgebase/article.aspx/767/10/how-to-change-dns-for-a-domain/>
- **Public RPC endpoints**, no key, no account:
  <https://www.publicnode.com/> and <https://sepolia-rollup.arbitrum.io/rpc>

## Design

- **Swiss style and Frutiger**: the layout is a reading of the International
  Typographic Style, grids, Helvetica, hairline rules and one accent.
  <https://en.wikipedia.org/wiki/International_Typographic_Style>
- **Lottie**, the animations on the first slide:
  <https://lottiefiles.com/>

## What is ours

The contracts, the server, the deck and the copy. The rest is standing on the
work above, and none of it would exist without a public testnet, a public RPC
endpoint and a demo that someone put online for free.

## A note on the fiction

The asset is called CAB and the setting is invented. No character, metal or
place in this deck belongs to anyone. The lab is not affiliated with Marvel,
Disney, Wakanda, or any bank.
