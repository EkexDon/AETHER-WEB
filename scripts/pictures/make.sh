#!/usr/bin/env bash
# Takes all pictures and films of the app anew:
#
#   scripts/pictures/make.sh <AETHER-OS checkout> [pictures|films [scene…]]
#
# The checkout needs its packages (npm ci); it is copied, not changed. Playwright
# needs a browser: `npx playwright install chromium`, or CHROMIUM=<path of one>.
# Pictures take a minute; films need ffmpeg (with libx264 and libsvtav1) and
# about half an hour, because every frame is taken and drawn by itself. With
# scenes ("films agent study:light") only those are made, without the day film.
set -euo pipefail
app=$(cd "${1:?path of the AETHER-OS checkout}" && pwd)
what=${2:-all}
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
server=
trap '[ -n "$server" ] && kill "$server"; rm -rf "$work"' EXIT

mkdir -p "$work/app/src-tauri/src/engine/"{export,intel}
cp -r "$app"/{src,plugins,index.html,package.json,vite.config.ts,tsconfig.json,CHANGELOG.md} "$work/app/"
cp -r "$app/src-tauri/src/engine/export/templates" "$work/app/src-tauri/src/engine/export/"
cp "$app/src-tauri/src/engine/intel/tools.json" "$work/app/src-tauri/src/engine/intel/"
ln -s "$app/node_modules" "$work/app/node_modules"
python3 "$here/demo-world.py" "$work/app"

(cd "$work" && npm init -y >/dev/null && npm install --no-fund --no-audit playwright sharp >/dev/null)
export NODE_PATH="$work/node_modules"
(cd "$work/app" && VITE_AETHER_MOCK=1 exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 1430 --strictPort >"$work/vite.log" 2>&1) &
server=$!
sleep 4

if [ "$what" != films ]; then
  node "$here/shoot.cjs" "$work/raw" hero today notes calendar
  node "$here/shoot.cjs" "$work/raw" code files web system
  node "$here/encode.cjs" "$work/raw"
fi

if [ "$what" != pictures ]; then
  only=("${@:3}")
  scenes=(planner note code project study history agent study:light code:dark project:dark)
  [ ${#only[@]} -eq 0 ] || scenes=("${only[@]}")
  mkdir -p "$work/scenes"
  for scene in "${scenes[@]}"; do
    node "$here/film.cjs" "$work/scenes" "$scene"
    # The history is only filmed wide; phones get a closer look at that.
    [ "$scene" = history ] || node "$here/film.cjs" "$work/scenes" "$scene@phone"
  done
  films=(note planner agent study-light code-dark project-dark)
  [ ${#only[@]} -eq 0 ] || films=("${only[@]//:/-}")
  node "$here/render-films.cjs" "$work/scenes" "$work/films" "${films[@]}"
  # Prints where the scenes start: enter that as CHAPTERS in src/content/data.ts.
  [ ${#only[@]} -gt 0 ] || node "$here/day-film.cjs" "$work/scenes" "$work/films"
  node "$here/publish-films.cjs" "$work/films"
fi
