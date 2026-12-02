#!/usr/bin/env bash
# Collects a few facts from the machine and leaves them at the report endpoint.
# Used by the ops workflow when SSH to the box is not answering.
tmp=$(mktemp)
{
  echo "host: $(hostname)"
  echo "time: $(date -Is)"
  echo "services: alpine=$(systemctl is-active alpine 2>&1) cloudflared=$(systemctl is-active cloudflared 2>&1)"
  echo "ingress:"
  grep -A1 "dlt-lab" /etc/cloudflared/config.yml 2>/dev/null | head -6
  echo "health local: $(curl -s -o /dev/null -m 8 -w '%{http_code}' http://127.0.0.1:3001/api/health)"
  echo "apex: $(curl -s -o /dev/null -m 15 -w '%{http_code}' https://dlt-lab.academy/)"
  echo "www: $(curl -s -o /dev/null -m 15 -w '%{http_code}' https://www.dlt-lab.academy/)"
  echo "old: $(curl -s -o /dev/null -m 15 -w '%{http_code}' https://dlt.kameloso.com/)"
} > "$tmp" 2>&1

python3 -c 'import json,sys; print(json.dumps({"text": open(sys.argv[1]).read()}))' "$tmp" \
  | curl -s -m 10 -X POST http://127.0.0.1:3001/api/ops/report -H 'content-type: application/json' --data-binary @- >/dev/null
rm -f "$tmp"
echo "reported"
