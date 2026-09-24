#!/usr/bin/env node
// npm run render — turns the recordings in .work/ into every file of the
// media contract in public/media/:
//   trailer.mp4 / .webm / -poster.jpg      (captions, 1920 wide)
//   hero-loop.mp4 / .webm / -poster.jpg    (no captions, 1600 wide, seamless loop)
//   aether-os-demo.gif                     (no captions, 960 wide, ≤ 8 MB)
//   clips/<name>.mp4 / .webm / .jpg        (no captions, 1280 wide, 4–8 s)
//   manifest.json
//
// Frames were captured whenever the compositor produced one; each segment
// is assembled with its real frame durations (concat demuxer), resampled to
// constant 30 fps, gets the pointer and click ripples drawn from the
// recorded input, is framed by the camera marks (a crop of the 2x capture,
// never past 1:1, so nothing is upscaled; edges moved off any line of text)
// and gets its captions and key caps on top.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { FFMPEG, FFPROBE, MEDIA_DIR, WORK_DIR, VIEWPORT, SCALE, readAppVersion } from "../lib/env.mjs";
import { renderOverlays, overlayKey, renderPointerSprites, OUT_W, OUT_H, SPRITE, RIPPLE_FRAMES } from "../lib/overlays.mjs";
import { snapCrop } from "../lib/director.mjs";

const FPS = 30;
const XFADE = 0.4; // crossfade between trailer scenes, s
const BG = "0x131312"; // app canvas, dark theme
const SEG_DIR = path.join(WORK_DIR, "segments");
const TAKE = "take";
const AR = VIEWPORT.height / VIEWPORT.width;
const CLIP_NAMES = ["launcher", "editor", "ai-agent", "graph", "tasks", "ide-terminal", "plugins", "themes"];
const TRAILER_ORDER = [
  ["card-intro", "intro"],
  [TAKE, "home"],
  [TAKE, "launcher"],
  [TAKE, "editor"],
  [TAKE, "graph"],
  [TAKE, "ai-ask"],
  [TAKE, "ai-approve"],
  [TAKE, "tasks"],
  [TAKE, "ide"],
  [TAKE, "plugins"],
  [TAKE, "history"],
  [TAKE, "sync"],
  [TAKE, "themes"],
  ["card-outro", "outro"],
];
// App scenes play slightly faster than recorded; the AI scenes keep real time.
const SCENE_SPEED = { default: 1.07, intro: 1, outro: 1, "ai-ask": 1, "ai-approve": 1 };
// Title cards: a slow push-in towards the copy (zoom reached at the end of the card).
const CARD_PUSH = { intro: { zoom: 1.045, x: 520, y: 430 }, outro: { zoom: 1.04, x: 520, y: 420 } };
// Waits cut out of a scene in the trailer (crossfaded over), as
// [from mark, offset s, to mark, offset s]: the agent writing out its tool
// call between the question and the approval dialog.
const SCENE_CUTS = { "ai-approve": [["beat:approve-sent", 0.35, "beat:approve-shown", -0.1]] };
const CUT_FADE = 0.3;
// Hero loop and GIF: windows inside the clean clips, in seconds from the clip
// start, or around a beat mark (`beat`, starting `before` s ahead of it).
// The AI window starts late in the stream, so most of it is the finished,
// rendered answer.
// The hero starts on the palette's results (the loop's first frame is also
// its poster), after the ⌘K key caps have gone.
const HERO = [
  { clip: "launcher", beat: "launcher-results", before: -0.25, len: 2.45 },
  { clip: "graph", from: 0.3, len: 4.0 },
  { clip: "ai-agent", beat: "ai-answered", before: 1.4, len: 5.0 },
  { clip: "tasks", from: 0.2, len: 3.9 },
];
const GIF = [
  { clip: "launcher", from: 0.15, len: 3.9 },
  { clip: "ai-agent", beat: "ai-answered", before: 1.3, len: 4.4 },
  { clip: "tasks", from: 0.2, len: 4.3 },
];
// Where in each clip its poster frame is taken: a fraction of its length, or
// `after` s past a beat. The AI poster is the finished answer before the
// pointer moves onto its links; the themes poster is light mode with focus on.
const POSTER_AT = {
  launcher: 0.55,
  editor: 0.97,
  "ai-agent": { beat: "ai-answered", after: 0.35 },
  graph: 0.62,
  tasks: 0.97,
  "ide-terminal": 0.96,
  plugins: 0.42,
  themes: 0.66,
};
const GIF_MAX_BYTES = 8 * 1024 * 1024;
const CLIP_MIN = 4;
const CLIP_MAX = 8;

// Colour: screencast JPEGs are full-range BT.601; the web expects BT.709 limited.
const FROM_JPEG = "scale=in_color_matrix=bt601:in_range=full,format=gbrp";
const TO_709 = "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p";
const TAG_709 = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
const X264_TMP = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "8", "-g", String(FPS), ...TAG_709, "-an"];

function run(bin, args) {
  const r = spawnSync(bin, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    console.error(`${bin} ${args.join(" ").slice(0, 4000)}\n${r.stderr}`);
    throw new Error(`${path.basename(bin)} failed (${r.status})`);
  }
  return r.stdout;
}
const ffmpeg = (args) => run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args]);

function probe(file) {
  const out = JSON.parse(run(FFPROBE, ["-v", "error", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]));
  const s = out.streams.find((x) => x.width) || {};
  const dur = Number(out.format?.duration);
  return { width: s.width, height: s.height, duration: Number.isFinite(dur) ? dur : null };
}

function loadRecording(name) {
  const dir = path.join(WORK_DIR, name);
  const file = path.join(dir, "recording.json");
  if (!fs.existsSync(file)) throw new Error(`Missing ${path.relative(process.cwd(), file)} — run npm run record first.`);
  const rec = JSON.parse(fs.readFileSync(file, "utf8"));
  rec.name = name;
  rec.dir = dir;
  rec.mark = (label, after = -Infinity) => {
    const m = rec.marks.find((x) => x.name === label && x.t >= after);
    if (!m) throw new Error(`Mark ${label} not found in ${name}`);
    return m.t;
  };
  return rec;
}
const recordings = new Map();
const recording = (name) => {
  if (!recordings.has(name)) recordings.set(name, loadRecording(name));
  return recordings.get(name);
};

/** Frames of [t0, t1) as a concat-demuxer list with real durations. */
function concatList(rec, t0, t1, listFile) {
  const fr = rec.frames;
  let i = 0;
  while (i + 1 < fr.length && fr[i + 1].t <= t0) i++;
  const lines = ["ffconcat version 1.0"];
  let last = null;
  for (; i < fr.length && fr[i].t < t1; i++) {
    const start = Math.max(fr[i].t, t0);
    const end = Math.min(i + 1 < fr.length ? fr[i + 1].t : t1, t1);
    if (end - start <= 0) continue;
    last = path.join(rec.dir, "frames", fr[i].file);
    lines.push(`file '${last}'`, `duration ${(end - start).toFixed(6)}`);
  }
  if (!last) throw new Error("empty segment");
  lines.push(`file '${last}'`);
  fs.writeFileSync(listFile, lines.join("\n") + "\n");
}


// ── Camera ─────────────────────────────────────────────────────────
// A camera state is a crop {x, y, w} in CSS px (h = w · 10/16). Each "cam"
// mark starts an eased move from wherever the camera is to its crop.

const FULL = { x: 0, y: 0, w: VIEWPORT.width };
const easeInOutCubic = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2);
const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, w: a.w + (b.w - a.w) * u });
const clamp01 = (u) => Math.min(1, Math.max(0, u));

function cameraTrack(rec) {
  if (rec.track) return rec.track;
  const track = [];
  for (const m of rec.marks.filter((x) => x.name === "cam")) {
    const from = track.length ? moveAt(track[track.length - 1], m.t) : FULL;
    let to = { x: m.data.x, y: m.data.y, w: m.data.w };
    if (m.data.snap && m.data.snap.boxes) {
      // Move the crop's edges off any line of text they would cut.
      const boxes = m.data.snap.boxes.map(([x, y, w, h, weight]) => ({ x, y, w, h, weight }));
      const snapped = snapCrop(to, boxes, { rect: m.data.snap.rect, ...m.data.snap.opts });
      to = { x: snapped.x, y: snapped.y, w: snapped.w };
      m.snapped = snapped;
    }
    track.push({ t0: m.t, dur: m.data.dur || 0, from, to, ease: "cubic" });
  }
  rec.track = track;
  return track;
}
function moveAt(mv, t) {
  if (mv.dur <= 0 || t >= mv.t0 + mv.dur) return mv.to;
  const u = clamp01((t - mv.t0) / mv.dur);
  return lerp(mv.from, mv.to, mv.ease === "linear" ? u : easeInOutCubic(u));
}
function cameraAt(track, t) {
  let cur = FULL;
  for (const mv of track) {
    if (mv.t0 > t) break;
    cur = moveAt(mv, t);
  }
  return cur;
}
const same = (a, b) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.w - b.w) < 0.01;

/**
 * A `perspective` filter that applies the camera over [t0, t1) of the
 * recording at `speed`, as expressions of the output frame number; null
 * when the camera shows the whole window throughout.
 */
function cameraFilter(track, t0, t1, speed) {
  const T = `(in/${FPS})`;
  const start = cameraAt(track, t0);
  // Pieces in output time: the state at t0 (or the move still running then), then every move that starts inside the window.
  const pieces = [];
  const active = [...track].reverse().find((mv) => mv.t0 <= t0);
  if (active && active.dur > 0 && t0 < active.t0 + active.dur) pieces.push({ a: -Infinity, mv: active, a0: (active.t0 - t0) / speed });
  else pieces.push({ a: -Infinity, still: start });
  for (const mv of track) if (mv.t0 > t0 && mv.t0 < t1) pieces.push({ a: (mv.t0 - t0) / speed, mv, a0: (mv.t0 - t0) / speed });
  const moving = pieces.some((p) => p.mv && !(same(p.mv.from, FULL) && same(p.mv.to, FULL)));
  if (!moving && same(start, FULL)) return null;

  const coord = (rect, k) => (k === "x" ? rect.x : k === "y" ? rect.y : k === "w" ? rect.w : rect.w * AR) * SCALE;
  const value = (p, k) => {
    if (p.still) return coord(p.still, k).toFixed(3);
    const f = coord(p.mv.from, k);
    const to = coord(p.mv.to, k);
    if (p.mv.dur <= 0 || Math.abs(to - f) < 1e-3) return to.toFixed(3);
    const U = `clip((${T}-${p.a0.toFixed(4)})/${(p.mv.dur / speed).toFixed(4)},0,1)`;
    const E = p.mv.ease === "linear" ? U : `if(lt(${U},0.5),4*pow(${U},3),1-pow(2-2*${U},3)/2)`;
    return `(${f.toFixed(3)}+${(to - f).toFixed(3)}*${E})`;
  };
  const expr = (k) => {
    let e = value(pieces[pieces.length - 1], k);
    for (let i = pieces.length - 2; i >= 0; i--) e = `if(lt(${T},${pieces[i + 1].a.toFixed(4)}),${value(pieces[i], k)},${e})`;
    return e;
  };
  const X = expr("x");
  const Y = expr("y");
  const W = expr("w");
  const H = expr("h");
  const q = (s) => `'${s}'`;
  return [
    "perspective=",
    `x0=${q(X)}:y0=${q(Y)}:`,
    `x1=${q(`${X}+${W}`)}:y1=${q(Y)}:`,
    `x2=${q(X)}:y2=${q(`${Y}+${H}`)}:`,
    `x3=${q(`${X}+${W}`)}:y3=${q(`${Y}+${H}`)}:`,
    "interpolation=cubic:sense=source:eval=frame",
  ].join("");
}

// ── Captions and key caps ──────────────────────────────────────────

/** Caption and key-cap overlays inside [t0, t1), in output seconds. */
function overlaysFor(rec, t0, t1, speed, { captions, keys }) {
  const out = [];
  const marks = rec.marks;
  if (captions) {
    marks.forEach((m, i) => {
      if (m.name !== "cap" || m.t >= t1) return;
      const hide = marks.slice(i + 1).find((x) => x.name === "cap-hide" || x.name === "cap");
      const hideT = hide ? hide.t : Infinity;
      // A caption shown before t0 is still on screen after a cut inside its scene.
      if (hideT <= t0) return;
      const end = Math.min(hideT, t1);
      out.push({ item: { kind: "cap", ...m.data }, a: (m.t - t0) / speed, b: (end - t0) / speed, fadeIn: 0.36, fadeOut: 0.3, rise: 16, slide: 0.52 });
    });
  }
  if (keys) {
    for (const m of marks) {
      if (m.name !== "keys") continue;
      const a = (m.t - t0) / speed;
      const b = a + (m.data.hold || 1100) / 1000 / speed;
      if (b <= 0 || m.t >= t1) continue;
      out.push({ item: { kind: "keys", caps: m.data.caps }, a, b, fadeIn: 0.14, fadeOut: 0.14, rise: 8, slide: 0.26 });
    }
  }
  return out;
}

function allOverlayItems() {
  const items = [];
  for (const m of recording(TAKE).marks) {
    if (m.name === "cap") items.push({ kind: "cap", ...m.data });
    if (m.name === "keys") items.push({ kind: "keys", caps: m.data.caps });
  }
  return items;
}
let overlayFiles = new Map();

// ── Pointer ────────────────────────────────────────────────────────
// Drawn onto the 2x capture before the camera (so it scales with the page
// it points at), from the recorded input: a steady 30 fps even where the
// screencast delivered fewer frames. While a drag runs the page draws it
// ("ptr:page-on" … "ptr:page-off"), so it stays glued to the dragged card.

/** Input → frame on screen: the post pointer is delayed by this much to match the page's reaction. */
const POINTER_LAG = 0.035;
const RIPPLE_S = RIPPLE_FRAMES / FPS;
let sprites = null;

function pointerModel(rec) {
  if (rec.ptr) return rec.ptr;
  const samples = (rec.pointer || []).map(([t, x, y, jump]) => ({ t: t + POINTER_LAG, x, y, jump: !!jump }));
  const vis = [{ t: -Infinity, on: false }];
  const downs = [];
  let shown = false;
  let paged = false;
  for (const m of rec.marks) {
    const t = m.t + POINTER_LAG;
    if (m.name === "ptr:show") shown = true;
    else if (m.name === "ptr:hide") shown = false;
    else if (m.name === "ptr:page-on") paged = true;
    else if (m.name === "ptr:page-off") paged = false;
    else if (m.name === "ptr:down") {
      downs.push({ t0: t, t1: Infinity, x: m.data.x, y: m.data.y, paged });
      continue;
    } else if (m.name === "ptr:up") {
      if (downs.length && downs[downs.length - 1].t1 === Infinity) downs[downs.length - 1].t1 = t;
      continue;
    } else continue;
    vis.push({ t, on: shown && !paged });
  }
  rec.ptr = { samples, vis, downs };
  return rec.ptr;
}

function pointerAt(model, t) {
  const s = model.samples;
  if (!s.length) return null;
  if (t <= s[0].t) return s[0];
  let lo = 0;
  let hi = s.length - 1;
  if (t >= s[hi].t) return s[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = s[lo];
  const b = s[hi];
  if (b.jump) return a;
  const u = (t - a.t) / (b.t - a.t);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

function visibleAt(model, t) {
  let on = false;
  for (const v of model.vis) {
    if (v.t > t) break;
    on = v.on;
  }
  return on;
}

/**
 * Piecewise-linear fit of per-frame values `v` (within `tol`), as an ffmpeg
 * expression of the frame number `n`: v0 + b·n + Σ c·max(0, n − k) for the
 * knots, plus Σ d·gte(n, j) for jumps (a warp, or a hidden stretch).
 */
function pwlExpr(v, tol = 0.35) {
  const N = v.length;
  // Steps: frame-to-frame jumps larger than any eased move makes in one frame.
  const steps = [];
  const cont = new Array(N);
  let off = 0;
  for (let i = 0; i < N; i++) {
    if (i > 0 && Math.abs(v[i] - v[i - 1]) > 150) {
      steps.push([i, v[i] - v[i - 1]]);
      off += v[i] - v[i - 1];
    }
    cont[i] = v[i] - off;
  }
  // Greedy piecewise-linear approximation of the continuous part.
  const knots = [0];
  let s0 = 0;
  for (let e = 2; e < N; e++) {
    const ok = () => {
      for (let i = s0 + 1; i < e; i++) {
        const lin = cont[s0] + ((cont[e] - cont[s0]) * (i - s0)) / (e - s0);
        if (Math.abs(lin - cont[i]) > tol) return false;
      }
      return true;
    };
    if (!ok()) {
      knots.push(e - 1);
      s0 = e - 1;
    }
  }
  if (knots[knots.length - 1] !== N - 1 && N > 1) knots.push(N - 1);
  const f = (x) => (Math.abs(x) < 1e-9 ? "0" : Number(x.toFixed(6)).toString());
  const terms = [f(cont[0])];
  let prevSlope = 0;
  for (let j = 0; j + 1 < knots.length; j++) {
    const a = knots[j];
    const b = knots[j + 1];
    const slope = (cont[b] - cont[a]) / (b - a);
    const dSlope = slope - prevSlope;
    if (Math.abs(dSlope) > 1e-9) terms.push(a === 0 ? `${f(dSlope)}*n` : `${f(dSlope)}*max(0,n-${a})`);
    prevSlope = slope;
  }
  for (const [j, d] of steps) terms.push(`${f(d)}*gte(n,${j})`);
  return terms.join("+").replace(/\+-/g, "-");
}

/** Runs of frames where `flag[i]` holds, as a sum of between(n, a, b). */
function runsExpr(flag) {
  const parts = [];
  for (let i = 0; i < flag.length; i++) {
    if (!flag[i]) continue;
    let j = i;
    while (j + 1 < flag.length && flag[j + 1]) j++;
    parts.push(`between(n,${i},${j})`);
    i = j;
  }
  return parts.length ? parts.join("+") : "0";
}

/**
 * Overlay positions (ffmpeg expressions of the output frame number) for the
 * pointer sprites over [t0, t1) of the recording at `speed`, plus the clicks
 * whose ripple shows in it. Expressions rather than sendcmd: a command sent
 * upstream of a buffering overlay lands a few frames early, an expression is
 * evaluated on the very frame it positions.
 */
function pointerTrack(rec, t0, t1, speed) {
  const model = pointerModel(rec);
  if (!model.samples.length) return null;
  const HALF = (SPRITE * SCALE) / 2;
  const frames = Math.ceil(((t1 - t0) / speed) * FPS) + 1;
  const xs = [];
  const ys = [];
  const up = [];
  const down = [];
  let last = null;
  for (let i = 0; i < frames; i++) {
    const t = t0 + (i / FPS) * speed;
    const vis = visibleAt(model, t);
    const p = pointerAt(model, t) || last || { x: 0, y: 0 };
    last = p;
    const pressed = vis && model.downs.some((d) => t >= d.t0 && t < d.t1);
    xs.push(Math.round((p.x * SCALE - HALF) * 10) / 10);
    ys.push(Math.round((p.y * SCALE - HALF) * 10) / 10);
    up.push(vis && !pressed);
    down.push(pressed);
  }
  if (!up.some(Boolean) && !down.some(Boolean)) return null;
  const X = pwlExpr(xs);
  const Y = pwlExpr(ys);
  const show = (flags, e) => `if(${runsExpr(flags)},${e},-10000)`;
  const ripples = model.downs
    .map((d) => ({ tau: (d.t0 - t0) / speed, x: d.x * SCALE - HALF, y: d.y * SCALE - HALF }))
    .filter((r) => r.tau > -RIPPLE_S + 0.05 && r.tau < (t1 - t0) / speed);
  return { pu: { x: show(up, X), y: show(up, Y) }, pd: { x: show(down, X), y: show(down, Y) }, ripples };
}

/**
 * Render [t0, t1) of a recording to a 1920×1200, 30 fps intermediate,
 * optionally sped up: pointer and ripples on the capture, then the camera,
 * then captions and key caps.
 */
function segment(rec, t0, t1, out, { speed = 1, track = cameraTrack(rec), captions = false, keys = true } = {}) {
  const list = out.replace(/\.mp4$/, ".txt");
  concatList(rec, t0, t1, list);
  const duration = (t1 - t0) / speed;
  const cam = cameraFilter(track, t0, t1, speed);
  const ovs = overlaysFor(rec, t0, t1, speed, { captions, keys });
  const ptr = pointerTrack(rec, t0, t1, speed);
  const inputs = ["-f", "concat", "-safe", "0", "-i", list];
  const graph = [];
  let last = "c0";
  let n = 1;
  if (ptr) {
    graph.push(`[0:v]setpts=PTS/${speed},fps=${FPS}:round=near,${FROM_JPEG}[c0]`);
    for (const r of ptr.ripples) {
      const skip = r.tau < 0 ? Math.ceil(-r.tau * FPS) : 0;
      inputs.push("-itsoffset", (r.tau + skip / FPS).toFixed(4), "-framerate", String(FPS), "-start_number", String(skip), "-i", sprites.ripple);
      graph.push(`[${last}][${n}:v]overlay=x=${r.x.toFixed(1)}:y=${r.y.toFixed(1)}:format=gbrp:eof_action=pass[c${n}]`);
      last = `c${n}`;
      n++;
    }
    for (const [name, file] of [["pu", sprites.dot], ["pd", sprites.down]]) {
      inputs.push("-loop", "1", "-framerate", String(FPS), "-t", (duration + 0.5).toFixed(3), "-i", file);
      graph.push(`[${last}][${n}:v]overlay=x='${ptr[name].x}':y='${ptr[name].y}':eval=frame:format=gbrp:eof_action=repeat[c${n}]`);
      last = `c${n}`;
      n++;
    }
    graph.push(`[${last}]${cam ? `${cam},` : ""}scale=${OUT_W}:${OUT_H}:flags=lanczos[b0]`);
  } else {
    graph.push(`[0:v]setpts=PTS/${speed},fps=${FPS}:round=near,${FROM_JPEG}${cam ? `,${cam}` : ""},scale=${OUT_W}:${OUT_H}:flags=lanczos[b0]`);
  }
  last = "b0";
  ovs.forEach((o, i) => {
    const file = overlayFiles.get(overlayKey(o.item));
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", duration.toFixed(3), "-i", file);
    const a = Math.max(0, o.a);
    const b = Math.max(a + 0.05, o.b);
    const y = `${o.rise}*pow(1-clip((t-${o.a.toFixed(3)})/${o.slide},0,1),3)+${(o.rise * 0.75).toFixed(1)}*clip((t-${b.toFixed(3)})/${o.fadeOut},0,1)`;
    const fadeIn = o.a >= 0 ? `,fade=t=in:st=${a.toFixed(3)}:d=${o.fadeIn}:alpha=1` : "";
    graph.push(`[${n}:v]format=rgba${fadeIn},fade=t=out:st=${b.toFixed(3)}:d=${o.fadeOut}:alpha=1[o${i}]`);
    graph.push(`[${last}][o${i}]overlay=x=0:y='${y}':eval=frame:format=gbrp:eof_action=pass[b${i + 1}]`);
    last = `b${i + 1}`;
    n++;
  });
  graph.push(`[${last}]${TO_709},setsar=1[v]`);
  ffmpeg([...inputs, "-filter_complex", graph.join(";"), "-map", "[v]", "-t", duration.toFixed(3), ...X264_TMP, out]);
  return { file: out, duration };
}

function sceneSegment(recName, scene) {
  const rec = recording(recName);
  const out = path.join(SEG_DIR, `${recName}-${scene}.mp4`);
  const speed = SCENE_SPEED[scene] ?? SCENE_SPEED.default;
  const t0 = rec.mark(`scene:${scene}:start`);
  const t1 = rec.mark(`scene:${scene}:end`);
  let track = cameraTrack(rec);
  if (CARD_PUSH[scene]) {
    const p = CARD_PUSH[scene];
    const w = VIEWPORT.width / p.zoom;
    const h = w * AR;
    const to = { x: Math.max(0, Math.min(VIEWPORT.width - w, p.x - w / 2)), y: Math.max(0, Math.min(VIEWPORT.height - h, p.y - h / 2)), w };
    track = [{ t0, dur: t1 - t0, from: FULL, to, ease: "linear" }];
  }
  const opts = { speed, track, captions: recName === TAKE, keys: recName === TAKE };
  const cuts = SCENE_CUTS[scene];
  if (!cuts) return segment(rec, t0, t1, out, opts);
  // Render the pieces between the cuts and crossfade them into one segment.
  const bounds = [t0];
  for (const [a, da, b, db] of cuts) bounds.push(rec.mark(a, t0) + da, rec.mark(b, t0) + db);
  bounds.push(t1);
  const parts = [];
  for (let i = 0; i < bounds.length; i += 2) {
    parts.push(segment(rec, bounds[i], bounds[i + 1], out.replace(/\.mp4$/, `-part${i / 2}.mp4`), opts));
  }
  const { graph, total } = xfadeGraph(parts, CUT_FADE);
  ffmpeg([...parts.flatMap((p) => ["-i", p.file]), "-filter_complex", graph, "-map", "[xf]", ...X264_TMP, out]);
  return { file: out, duration: total };
}

function clipSegment(name) {
  const rec = recording(TAKE);
  const out = path.join(SEG_DIR, `clip-${name}.mp4`);
  const t0 = rec.mark(`clip:${name}:start`);
  const t1 = rec.mark(`clip:${name}:end`, t0);
  const s = segment(rec, t0, t1, out, { captions: false, keys: true });
  return { ...s, rec, t0, speed: 1 };
}

/** Crossfade a list of equally formatted segments; returns the filtergraph and total length. */
function xfadeGraph(segs, fade) {
  const parts = [];
  let acc = segs[0].duration;
  let prev = "[0:v]";
  for (let k = 1; k < segs.length; k++) {
    const offset = acc - fade;
    const label = k === segs.length - 1 ? "[xf]" : `[x${k}]`;
    parts.push(`${prev}[${k}:v]xfade=transition=fade:duration=${fade}:offset=${offset.toFixed(3)}${label}`);
    prev = label;
    acc = offset + segs[k].duration;
  }
  if (segs.length === 1) parts.push("[0:v]null[xf]");
  return { graph: parts.join(";"), total: acc };
}

const X264_FINAL = (crf) => ["-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-pix_fmt", "yuv420p", "-profile:v", "high", "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709:fullrange=off", ...TAG_709, "-movflags", "+faststart", "-an"];
const VP9_FINAL = (crf) => ["-c:v", "libvpx-vp9", "-crf", String(crf), "-b:v", "0", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", "-tile-columns", "2", "-pix_fmt", "yuv420p", ...TAG_709, "-an"];

function encodePair(master, base, { width, crf264, crfVp9 }) {
  const vf = `${width === OUT_W ? "null" : `scale=${width}:-2:flags=lanczos`},setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709`;
  ffmpeg(["-i", master, "-vf", vf, ...X264_FINAL(crf264), `${base}.mp4`]);
  ffmpeg(["-i", master, "-vf", vf, ...VP9_FINAL(crfVp9), `${base}.webm`]);
}

/** A still from an intermediate (limited-range BT.709) as a full-range JPEG. */
function still(src, at, out, width) {
  ffmpeg(["-ss", at.toFixed(3), "-i", src, "-frames:v", "1", "-vf", `scale=${width}:-2:flags=lanczos:in_color_matrix=bt709:in_range=tv:out_color_matrix=bt601:out_range=full,format=yuvj420p`, "-q:v", "2", out]);
}


/** Cut `len` s starting at `from` out of an intermediate (re-encoded, frame exact). */
function cut(src, from, len, out) {
  ffmpeg(["-ss", from.toFixed(3), "-i", src, "-t", len.toFixed(3), ...X264_TMP, out]);
  return { file: out, duration: len };
}

/** Crossfade the last X s into the first X s so the result loops without a visible seam. */
function loopify(seq, out, X) {
  const L = seq.duration;
  ffmpeg([
    "-i", seq.file, "-i", seq.file,
    "-filter_complex",
    `[0:v]trim=start=${X},setpts=PTS-STARTPTS[body];[1:v]trim=end=${X},setpts=PTS-STARTPTS[head];[body][head]xfade=transition=fade:duration=${X}:offset=${(L - 2 * X).toFixed(3)}[v]`,
    "-map", "[v]", ...X264_TMP, out,
  ]);
  return { file: out, duration: L - X };
}

function montage(segs, out, fade) {
  const { graph, total } = xfadeGraph(segs, fade);
  ffmpeg([...segs.flatMap((s) => ["-i", s.file]), "-filter_complex", graph, "-map", "[xf]", ...X264_TMP, out]);
  return { file: out, duration: total };
}

/** Start of a hero/GIF window in the finished clip's timeline. */
function windowStart(w, clip) {
  if (w.beat === undefined) return w.from;
  const t = clip.rec.mark(`beat:${w.beat}`, clip.t0);
  return (t - clip.t0) / clip.speed - clip.headCut - w.before;
}

function pieces(spec, clips, prefix) {
  return spec.map((w, i) => {
    const c = clips[w.clip];
    const from = Math.max(0, windowStart(w, c));
    const len = Math.min(w.len, c.duration - from);
    return cut(c.file, from, len, path.join(SEG_DIR, `${prefix}-${i}.mp4`));
  });
}

// ── main ───────────────────────────────────────────────────────────
fs.mkdirSync(SEG_DIR, { recursive: true });
fs.mkdirSync(path.join(MEDIA_DIR, "clips"), { recursive: true });
const started = Date.now();

console.log("[render] captions, key caps and pointer");
overlayFiles = await renderOverlays(allOverlayItems(), path.join(WORK_DIR, "overlays"));
sprites = await renderPointerSprites(path.join(WORK_DIR, "overlays"), SCALE);

// 1 · Trailer
console.log("[render] trailer segments");
const trailerSegs = TRAILER_ORDER.map(([rec, scene]) => {
  const s = sceneSegment(rec, scene);
  console.log(`  · ${scene.padEnd(12)} ${s.duration.toFixed(2)} s`);
  return { ...s, scene };
});
{
  const { graph, total } = xfadeGraph(trailerSegs, XFADE);
  const fades = `[xf]fade=t=in:st=0:d=0.5:color=${BG},fade=t=out:st=${(total - 0.8).toFixed(3)}:d=0.8:color=${BG}[v]`;
  const master = path.join(SEG_DIR, "trailer-master.mp4");
  ffmpeg([...trailerSegs.flatMap((s) => ["-i", s.file]), "-filter_complex", `${graph};${fades}`, "-map", "[v]", ...X264_TMP, master]);
  console.log(`[render] trailer ${total.toFixed(1)} s → mp4 + webm`);
  encodePair(master, path.join(MEDIA_DIR, "trailer"), { width: OUT_W, crf264: 20, crfVp9: 33 });
}

// 2 · Clips (no captions)
console.log("[render] clips");
const clipSegs = {};
for (const name of CLIP_NAMES) {
  let s = { ...clipSegment(name), headCut: 0 };
  // Keep every clip within 4–8 s: a long take is sped up by at most 15 %;
  // if it is still too long its start is cut (the payoff is at the end).
  if (s.duration > CLIP_MAX) {
    const speed = Math.min(1.15, s.duration / (CLIP_MAX - 0.05));
    const spedLen = s.duration / speed;
    const headCut = Math.max(0, spedLen - (CLIP_MAX - 0.05));
    const len = spedLen - headCut;
    const sped = path.join(SEG_DIR, `clip-${name}-fit.mp4`);
    ffmpeg(["-i", s.file, "-vf", `setpts=PTS/${speed.toFixed(4)},fps=${FPS},trim=start=${headCut.toFixed(3)},setpts=PTS-STARTPTS`, "-t", len.toFixed(3), ...X264_TMP, sped]);
    s = { ...s, file: sped, duration: len, raw: s.duration, speed, headCut };
  }
  if (s.duration < CLIP_MIN) console.warn(`  ! clip ${name} is only ${s.duration.toFixed(2)} s`);
  clipSegs[name] = s;
  const base = path.join(MEDIA_DIR, "clips", name);
  encodePair(s.file, base, { width: 1280, crf264: 20, crfVp9: 34 });
  const at = POSTER_AT[name] ?? 0.66;
  const posterT = typeof at === "number" ? s.duration * at : windowStart({ beat: at.beat, before: -at.after }, s);
  still(s.file, Math.max(0, Math.min(s.duration - 0.1, posterT)), `${base}.jpg`, 1280);
  console.log(`  · ${name.padEnd(12)} ${s.duration.toFixed(2)} s${s.raw ? ` (from ${s.raw.toFixed(2)} s at ${s.speed.toFixed(2)}x)` : ""}`);
}

// 3 · Hero loop: montage, then crossfade its tail into its head so it loops seamlessly.
console.log("[render] hero loop");
{
  const seq = montage(pieces(HERO, clipSegs, "hero"), path.join(SEG_DIR, "hero-seq.mp4"), 0.45);
  const master = loopify(seq, path.join(SEG_DIR, "hero-master.mp4"), 0.6);
  encodePair(master.file, path.join(MEDIA_DIR, "hero-loop"), { width: 1600, crf264: 20, crfVp9: 34 });
  still(master.file, 0, path.join(MEDIA_DIR, "hero-loop-poster.jpg"), 1600);
  console.log(`  · ${master.duration.toFixed(2)} s`);
}

// 4 · README / website GIF
console.log("[render] gif");
{
  const seq = loopify(montage(pieces(GIF, clipSegs, "gif"), path.join(SEG_DIR, "gif-seq.mp4"), 0.35), path.join(SEG_DIR, "gif-loop.mp4"), 0.4);
  const out = path.join(MEDIA_DIR, "aether-os-demo.gif");
  for (const fps of [15, 12, 10]) {
    ffmpeg([
      "-i", seq.file,
      "-filter_complex",
      `fps=${fps},scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=200[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
      "-loop", "0", out,
    ]);
    const size = fs.statSync(out).size;
    console.log(`  · ${fps} fps, ${seq.duration.toFixed(2)} s → ${(size / 1048576).toFixed(2)} MB`);
    if (size <= GIF_MAX_BYTES) break;
  }
}

// 5 · Trailer poster: the finished AI answer next to the note it quotes, framed as in the clip (no caption).
{
  const c = clipSegs["ai-agent"];
  const at = windowStart({ beat: "ai-answered", before: -0.35 }, c);
  still(c.file, Math.min(c.duration - 0.1, at), path.join(MEDIA_DIR, "trailer-poster.jpg"), OUT_W);
}

// 6 · Manifest
const files = [];
function walk(dir) {
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(mp4|webm|jpg|gif)$/.test(f)) {
      const info = probe(p);
      const ext = path.extname(f).slice(1);
      const kind = ext === "jpg" ? "image" : ext === "gif" ? "gif" : "video";
      files.push({
        path: path.relative(MEDIA_DIR, p).split(path.sep).join("/"),
        kind,
        width: info.width,
        height: info.height,
        duration_s: kind === "image" ? null : Math.round(info.duration * 100) / 100,
        bytes: fs.statSync(p).size,
      });
    }
  }
}
walk(MEDIA_DIR);
const manifest = {
  generated_at: new Date().toISOString(),
  app_version: readAppVersion(),
  source: "Recorded from the AETHER-OS UI running in its browser preview (npm run dev:mock) with the built-in mock backend and demo vault.",
  files,
};
fs.writeFileSync(path.join(MEDIA_DIR, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
const total = files.reduce((s, f) => s + f.bytes, 0);
console.log(`[render] ${files.length} files, ${(total / 1048576).toFixed(1)} MB in public/media (${((Date.now() - started) / 1000).toFixed(0)} s)`);
for (const f of files) console.log(`  ${f.path.padEnd(28)} ${String(f.width).padStart(4)}×${String(f.height).padEnd(4)} ${f.duration_s === null ? "      " : `${f.duration_s.toFixed(2).padStart(5)}s`} ${(f.bytes / 1048576).toFixed(2).padStart(6)} MB`);
