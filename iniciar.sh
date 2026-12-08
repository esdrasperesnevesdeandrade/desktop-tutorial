#!/bin/sh
cd "$(dirname "$0")"
[ -d node_modules/oracledb ] || npm install --omit=dev --no-audit --no-fund
( sleep 1; xdg-open http://localhost:3001 2>/dev/null || open http://localhost:3001 2>/dev/null ) &
exec node server.js
