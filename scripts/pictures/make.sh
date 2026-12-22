#!/usr/bin/env bash
# Takes all pictures of the app anew: scripts/pictures/make.sh <AETHER-OS checkout>
# The checkout needs its packages (npm ci); it is copied, not changed. Playwright
# needs a browser: `npx playwright install chromium`, or CHROMIUM=<path of one>.
set -euo pipefail
app=$(cd "${1:?path of the AETHER-OS checkout}" && pwd)
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
server=
trap '[ -n "$server" ] && kill "$server"; rm -rf "$work"' EXIT

mkdir -p "$work/app/src-tauri/src/engine/export" "$work/raw"
cp -r "$app"/{src,plugins,index.html,package.json,vite.config.ts,tsconfig.json,CHANGELOG.md} "$work/app/"
cp -r "$app/src-tauri/src/engine/export/templates" "$work/app/src-tauri/src/engine/export/"
ln -s "$app/node_modules" "$work/app/node_modules"
python3 "$here/demo-world.py" "$work/app"

(cd "$work" && npm init -y >/dev/null && npm install --no-fund --no-audit playwright sharp >/dev/null)
export NODE_PATH="$work/node_modules"
(cd "$work/app" && VITE_AETHER_MOCK=1 exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 1430 --strictPort >"$work/vite.log" 2>&1) &
server=$!
sleep 4

node "$here/shoot.cjs" "$work/raw" planner note code project &
node "$here/shoot.cjs" "$work/raw" hero study history &
wait %2; wait %3
node "$here/shoot.cjs" "$work/raw" phone planner note project study
node "$here/encode.cjs" "$work/raw"
