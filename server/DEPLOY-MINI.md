# Deploying a second copy on a Mac mini or an Ubuntu box

The lab is a single Node process and a folder of static files. A second
deployment needs three things: the code, an `.env` with a relayer key and the
contract addresses, and a public route to port 3002.

The contracts are already deployed. Nothing here needs Foundry, only Node 20.

## 1. Copy the code

From a machine that already has it:

```
rsync -az --exclude node_modules --exclude .env --exclude data/state.json \
  ~/Downloads/crypto/alpine/server/ jesus@<mini>:~/dlt-lab/server/
```

`data/state.json` is deliberately excluded: it holds the private keys of every
test wallet. A new deployment starts with an empty room.

## 2. Install Node and the dependencies

Ubuntu:

```
sudo apt-get update && sudo apt-get install -y nodejs npm
```

macOS:

```
brew install node
```

Then:

```
cd ~/dlt-lab/server
npm install --omit=dev
```

## 3. Write the environment

```
cp .env.example .env
```

Fill in `RPC_URL`, `RELAYER_KEY`, `EXPLORER` and the deployed addresses. The
current Sepolia set is in the README. The relayer needs gas on whichever chain
`RPC_URL` points at; balances do not cross chains.

## 4. Run it as a service

```
PORT=3002 bash scripts/install-service.sh
```

That writes a systemd unit on Linux or a launchd plist on macOS, enables it and
starts it. Check with `curl -s localhost:3002/api/health`.

## 4b. One hostname or several

Leave `COOKIE_DOMAIN` empty. A value like `.kameloso.com` scopes the session
cookie to that domain only, so any second hostname serves the page but every
API call comes back 401: the balances paint once from the creation response and
then never move. This cost an hour on `dlt-lab.academy`, and the act suite did
not catch it because the harness sends its cookie header directly and never
applies a domain rule.

## 5. Give it a public route

The mini is on a tailnet, not on a public address, so a tunnel is the honest
option. With Cloudflare:

```
cloudflared tunnel create dlt-lab-academy
cloudflared tunnel route dns dlt-lab-academy dlt-lab.academy
cloudflared tunnel run --url http://localhost:3002 dlt-lab-academy
```

Or run it as a service with `cloudflared service install`.

## 6. DNS

`dlt-lab.academy` was bought at Namecheap. The clean path:

1. Add the domain to Cloudflare (free plan).
2. Cloudflare gives you two nameservers.
3. At Namecheap, Domain List, Manage, Nameservers, Custom DNS, paste those two.
4. Wait for propagation, then create the tunnel CNAME in Cloudflare DNS.

If you would rather keep Namecheap's DNS, the domain needs an `A` record to a
public address, which the mini does not have. That is why the tunnel is the
short path.

## 7. Before the room sees it

```
LIVE=1 BASE=https://dlt-lab.academy node --test test/acts.test.mjs
```

Seven acts, asserting on balances and scores rather than HTTP status. If that
is green, the deployment is good.

## What not to copy

- `.env`, it contains the relayer key.
- `data/state.json`, it contains every wallet's private key.
- `node_modules`, it is 480 MB and platform specific.
