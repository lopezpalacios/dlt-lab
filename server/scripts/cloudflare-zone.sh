#!/usr/bin/env bash
# Adds (or finds) a zone in Cloudflare and prints the nameservers to set at the
# registrar. Needs a token with Zone:Create and Zone:Read on the account.
#
#   CLOUDFLARE_API_TOKEN=... bash scripts/cloudflare-zone.sh dlt-lab.academy
#
# With ADD=1 it also points the hostname at an existing tunnel, which requires
# the zone to be active (nameservers already moved).
set -euo pipefail

API=https://api.cloudflare.com/client/v4
DOMAIN="${1:-dlt-lab.academy}"
TUNNEL="${TUNNEL_ID:-d90149b7-1e26-4ecb-b2b2-e7b6556d77e0}"

[ -n "${CLOUDFLARE_API_TOKEN:-}" ] || { echo "set CLOUDFLARE_API_TOKEN" >&2; exit 1; }

cf() { curl -fsS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H 'content-type: application/json' "$@"; }

ACCOUNT=$(cf "$API/accounts" | python3 -c 'import json,sys; a=json.load(sys.stdin)["result"]; print(a[0]["id"] if a else "")')
[ -n "$ACCOUNT" ] || { echo "token sees no account" >&2; exit 1; }
echo "account $ACCOUNT"

ZONE_JSON=$(cf "$API/zones?name=$DOMAIN")
ZONE=$(echo "$ZONE_JSON" | python3 -c 'import json,sys; r=json.load(sys.stdin)["result"]; print(r[0]["id"] if r else "")')

if [ -z "$ZONE" ]; then
  echo "creating zone $DOMAIN"
  cf -X POST "$API/zones" -d "{\"name\":\"$DOMAIN\",\"account\":{\"id\":\"$ACCOUNT\"},\"jump_start\":false}" >/dev/null
  sleep 3
  ZONE_JSON=$(cf "$API/zones?name=$DOMAIN")
  ZONE=$(echo "$ZONE_JSON" | python3 -c 'import json,sys; r=json.load(sys.stdin)["result"]; print(r[0]["id"])')
else
  echo "zone exists: $ZONE"
fi

echo
echo "nameservers to set at the registrar:"
echo "$ZONE_JSON" | python3 -c '
import json,sys
z=json.load(sys.stdin)["result"][0]
print("  status:", z["status"])
for ns in z["name_servers"]:
    print("  ", ns)
'

if [ "${ADD:-0}" = "1" ]; then
  STATUS=$(echo "$ZONE_JSON" | python3 -c 'import json,sys; print(json.load(sys.stdin)["result"][0]["status"])')
  if [ "$STATUS" != "active" ]; then
    echo
    echo "zone is $STATUS, not active. Set the nameservers first, then re-run with ADD=1." >&2
    exit 2
  fi
  echo
  echo "pointing $DOMAIN at tunnel $TUNNEL"
  cf -X POST "$API/zones/$ZONE/dns_records" \
    -d "{\"type\":\"CNAME\",\"name\":\"$DOMAIN\",\"content\":\"$TUNNEL.cfargotunnel.com\",\"proxied\":true}" \
    | python3 -c 'import json,sys; r=json.load(sys.stdin); print("  ", r.get("success"), (r.get("result") or {}).get("name",""))'
  echo
  echo "now add the hostname to /etc/cloudflared/config.yml and restart cloudflared:"
  echo "  - hostname: $DOMAIN"
  echo "    service: http://127.0.0.1:3001"
fi
