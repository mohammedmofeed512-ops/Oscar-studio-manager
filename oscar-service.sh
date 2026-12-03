#!/bin/bash
# Runs Oscar in the background (used by the auto-start service; no window needed)
cd "$(dirname "$0")"
for p in /opt/homebrew/bin /usr/local/bin "$HOME/.nvm/versions/node/"*/bin; do
  [ -x "$p/node" ] && export PATH="$p:$PATH"
done
export PORT="${PORT:-5050}"
echo "==== $(date) starting ===="
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm install --no-audit --no-fund || exit 1
fi
if [ ! -f dist/index.html ] || [ -n "$(find src index.html -newer dist/index.html 2>/dev/null | head -1)" ]; then
  npm run build || exit 1
fi
OLD=$(lsof -ti tcp:"$PORT" -sTCP:LISTEN 2>/dev/null); [ -n "$OLD" ] && kill $OLD 2>/dev/null && sleep 2
# caffeinate keeps the Mac from sleeping while the server runs (the screen can still turn off)
exec /usr/bin/caffeinate -i npm start
