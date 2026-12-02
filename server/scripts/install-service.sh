#!/usr/bin/env bash
# Installs the lab as a service on Linux (systemd) or macOS (launchd).
#   PORT=3002 bash scripts/install-service.sh
set -euo pipefail

PORT="${PORT:-3002}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
NODE="$(command -v node || true)"

if [ -z "$NODE" ]; then
  echo "node not found on PATH" >&2
  exit 1
fi
if [ ! -f "$DIR/.env" ]; then
  echo "missing $DIR/.env, copy .env.example and fill it in" >&2
  exit 1
fi

if [ "$(uname)" = "Linux" ]; then
  UNIT=/etc/systemd/system/dlt-lab.service
  sudo tee "$UNIT" >/dev/null <<EOF
[Unit]
Description=DLT Lab
After=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$DIR
ExecStart=$NODE --env-file=$DIR/.env src/index.mjs
Environment=PORT=$PORT
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF
  sudo systemctl daemon-reload
  sudo systemctl enable --now dlt-lab
  sudo systemctl --no-pager status dlt-lab | head -12
else
  PLIST="$HOME/Library/LaunchAgents/com.dltlab.server.plist"
  mkdir -p "$HOME/Library/LaunchAgents"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.dltlab.server</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>--env-file=$DIR/.env</string>
    <string>src/index.mjs</string>
  </array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>EnvironmentVariables</key>
  <dict><key>PORT</key><string>$PORT</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>/tmp/dlt-lab.log</string>
  <key>StandardErrorPath</key><string>/tmp/dlt-lab.err</string>
</dict>
</plist>
EOF
  launchctl unload "$PLIST" 2>/dev/null || true
  launchctl load "$PLIST"
  echo "loaded $PLIST, logs at /tmp/dlt-lab.log"
fi

echo
echo "waiting for the port"
for i in $(seq 1 20); do
  if curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1; then
    echo "up on http://localhost:$PORT"
    exit 0
  fi
  sleep 1
done
echo "did not come up, check the service logs" >&2
exit 1
