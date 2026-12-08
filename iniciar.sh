#!/bin/sh
cd "$(dirname "$0")"
for pid in $(lsof -ti tcp:3001 -sTCP:LISTEN 2>/dev/null); do
  ps -p "$pid" -o comm= | grep -q node && { echo "Encerrando versao anterior na porta 3001 (processo $pid)"; kill "$pid"; sleep 1; }
done
[ -d node_modules/oracledb ] || npm install --omit=dev --no-audit --no-fund
( sleep 1; xdg-open http://localhost:3001 2>/dev/null || open http://localhost:3001 2>/dev/null ) &
exec node server.js
