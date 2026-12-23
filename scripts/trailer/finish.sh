#!/usr/bin/env bash
# Puts picture and sound of a trailer together:
#
#   scripts/trailer/finish.sh <scenes> <out> youtube|tiktok
#
# <scenes> is the folder that film.cjs fills (see ../pictures/make.sh). Needs
# ffmpeg, Playwright's browser, and python3 with numpy and scipy (PYTHON=<path>).
set -euo pipefail
scenes=${1:?folder of the scenes}; out=${2:?folder for the trailer}; which=${3:?youtube or tiktok}
here=$(cd "$(dirname "$0")" && pwd)
name=aether-trailer-$which
mkdir -p "$out"
[ -n "${KEEP_PICTURE:-}" ] || node "$here/render.cjs" "$scenes" "$out" "$which"
node "$here/events.mjs" "$which" > "$out/$name.json"
"${PYTHON:-python3}" "$here/music.py" "$out/$name.wav" < "$out/$name.json"
# As loud as both platforms play it: -14 LUFS, and never above -1 dB.
loud=$(ffmpeg -hide_banner -nostats -i "$out/$name.wav" -af ebur128 -f null - 2>&1 | awk '/^ +I:/ {v=$2} END {print v}')
gain=$(awk -v l="$loud" 'BEGIN {printf "%.2f", -14 - l}')
# The levels are what phones and laptops can play in hardware at 60 pictures a second.
crf=18; level=5.2; [ "$which" = tiktok ] && { crf=16; level=4.2; }
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$out/$name.txt" -i "$out/$name.wav" \
  -vf format=yuv420p -c:v libx264 -preset slow -tune animation -crf $crf -profile:v high -level "$level" -refs 4 -g 60 -bf 2 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -af "volume=${gain}dB,alimiter=limit=0.891:level=false" -c:a aac -b:a 320k -ar 48000 \
  -shortest -movflags +faststart "$out/$name.mp4"
size=$(ffprobe -v error -select_streams v -show_entries stream=width,height -of csv=p=0 "$out/$name.mp4")
[ "$size" = "$([ "$which" = tiktok ] && echo 1080,1920 || echo 3840,2160)" ] || { echo "wrong size: $size" >&2; exit 1; }
echo "$name.mp4: $size, $(du -h "$out/$name.mp4" | cut -f1), sound turned by $gain dB"
