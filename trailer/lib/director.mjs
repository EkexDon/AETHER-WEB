// Human-looking input for the recording: eased, slightly curved pointer
// paths, uneven typing, and marks on the frame clock for everything that is
// added in post — the pointer and its clicks, camera moves, captions and key
// caps. render.mjs draws those, so the pointer moves at a steady 30 fps and a
// camera zoom never crops or scales a caption.
import { VIEWPORT } from "./env.mjs";

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const KEY_GLYPHS = { Meta: "⌘", Shift: "⇧", Alt: "⌥", Control: "⌃", Enter: "↵", Escape: "Esc", Backspace: "⌫", Tab: "⇥" };

/** The camera never zooms past this: 1440 / 1.5 = 960 CSS px = 1920 captured px, i.e. 1:1 in the 1920 px trailer. */
export const MAX_ZOOM = 1.5;

/** Default zoom limit for framing a region; AI answers and dialogs ask for MAX_ZOOM explicitly. */
const FRAME_ZOOM = 1.4;
/** The lower-left band of the frame (share of width, share of height) that the caption and key caps occupy. */
const CAPTION_BAND = { w: 0.45, h: 0.16 };

/**
 * The 16:10 crop (CSS px) that frames `rect` with `pad` around it, between
 * `minZoom` and `maxZoom`, kept inside the viewport. `zoom` forces a zoom;
 * `focus` moves the centre; `anchor` ("top", "bottom") pins that edge of the
 * rect. Unless `safe` is false, a rect that would end under the caption band
 * is lifted above it (when it fits), so a caption never covers the action.
 */
export function cropFor(rect, { zoom, pad = 56, maxZoom = FRAME_ZOOM, minZoom = 1, focus, anchor, safe = true, clear = false } = {}) {
  const VW = VIEWPORT.width;
  const VH = VIEWPORT.height;
  const AR = VH / VW;
  if (!rect) return { x: 0, y: 0, w: VW };
  let w = zoom ? VW / zoom : Math.max(rect.w + 2 * pad, (rect.h + 2 * pad) / AR);
  // `clear`: zoom out as far as needed for the rect to fit above the caption band.
  if (clear) w = Math.max(w, (rect.h + 2 * Math.min(pad, 24)) / (1 - CAPTION_BAND.h) / AR);
  w = clamp(w, VW / Math.max(maxZoom, zoom || 0), VW / minZoom);
  const h = w * AR;
  const cx = focus?.x ?? rect.x + rect.w / 2;
  let cy = focus?.y ?? rect.y + rect.h / 2;
  if (anchor === "top") cy = rect.y - pad + h / 2;
  if (anchor === "bottom") cy = rect.y + rect.h + pad - h / 2;
  const x = clamp(cx - w / 2, 0, VW - w);
  let y = clamp(cy - h / 2, 0, VH - h);
  const margin = Math.min(pad, 24);
  if (safe && rect.x < x + w * CAPTION_BAND.w && rect.h + 2 * margin <= h * (1 - CAPTION_BAND.h)) {
    const bottom = rect.y + rect.h + margin;
    const limit = y + h * (1 - CAPTION_BAND.h);
    if (bottom > limit) y = clamp(y + (bottom - limit), 0, VH - h);
  }
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, w: Math.round(w * 100) / 100 };
}

/**
 * Move the edges of `crop` (the sides by up to `search`, the top by up to
 * `vsearch` CSS px, keeping 16:10, the zoom limits and `rect` inside) so
 * that no edge runs through a line of text. `boxes` are the page's visible
 * line boxes (overlay.js textBoxes()). Cutting a word costs more the deeper
 * the cut; moving an edge costs a little per pixel, so the crop only moves
 * as far as it has to. Each edge's cost is capped: where no clean line
 * exists nearby (dense UI), the crop stays where it was composed. `lockX`
 * keeps the sides where they are (a shot composed on panel edges) and makes
 * the top harder to move.
 */
export function snapCrop(crop, boxes, { rect = null, maxZoom = MAX_ZOOM, minZoom = 1, search = 96, vsearch = 40, lockX = false, safe = true } = {}) {
  const VW = VIEWPORT.width;
  const VH = VIEWPORT.height;
  const AR = VH / VW;
  const EDGE_CAP = 140;
  const edge = (c) => Math.min(c, EDGE_CAP);
  const topWeight = lockX ? 1.5 : 0.5;
  const minW = VW / Math.min(MAX_ZOOM, maxZoom);
  const maxW = VW / minZoom;
  const h0 = crop.w * AR;
  // Cost of a vertical edge at each x (over the crop's rows) and of a horizontal edge at each y.
  const vcost = new Float64Array(VW + 1);
  const hcost = new Float64Array(VH + 1);
  for (const b of boxes) {
    // Covered text, or text behind an open dialog or palette (dimmed and blurred), hardly counts.
    const wgt = (b.weight ?? 1) <= 0.25 ? 0.02 : b.weight ?? 1;
    if (b.y < crop.y + h0 + 16 && b.y + b.h > crop.y - 16) {
      for (let x = Math.max(1, Math.ceil(b.x + 1)); x <= Math.min(VW - 1, Math.floor(b.x + b.w - 1)); x++) {
        vcost[x] += wgt * (12 + Math.min(x - b.x, b.x + b.w - x));
      }
    }
    if (b.x < crop.x + crop.w + 16 && b.x + b.w > crop.x - 16) {
      for (let y = Math.max(1, Math.ceil(b.y + 1)); y <= Math.min(VH - 1, Math.floor(b.y + b.h - 1)); y++) {
        hcost[y] += wgt * (12 + 2 * Math.min(y - b.y, b.y + b.h - y));
      }
    }
  }
  const range = (c, lo, hi) => {
    const out = [];
    for (let v = Math.max(lo, Math.round(c - search)); v <= Math.min(hi, Math.round(c + search)); v += 2) out.push(v);
    if (c >= lo && c <= hi && !out.includes(Math.round(c))) out.push(Math.round(c));
    if (!out.includes(lo) && Math.abs(c - lo) < search * 1.6) out.push(lo);
    if (!out.includes(hi) && Math.abs(c - hi) < search * 1.6) out.push(hi);
    return out;
  };
  const lefts = lockX ? [crop.x] : range(crop.x, 0, VW);
  const rights = lockX ? [crop.x + crop.w] : range(crop.x + crop.w, 0, VW);
  let best = { cost: Infinity, x: crop.x, y: crop.y, w: crop.w };
  for (const L of lefts) {
    if (rect && !lockX && L > rect.x + 0.5) continue;
    for (const R of rights) {
      const W = R - L;
      if (!lockX && (W < minW - 0.5 || W > maxW + 0.5)) continue;
      if (rect && !lockX && R < rect.x + rect.w - 0.5) continue;
      const H = W * AR;
      const base =
        edge(vcost[Math.round(L)]) + edge(vcost[Math.round(R)]) + 0.5 * (Math.abs(L - crop.x) + Math.abs(R - crop.x - crop.w)) + 0.8 * Math.abs(W - crop.w);
      if (base >= best.cost) continue;
      const fits = rect && rect.h <= H;
      const tops = [];
      for (let T = Math.max(0, Math.round(crop.y - vsearch)); T <= Math.min(VH - H, crop.y + vsearch); T += 2) tops.push(T);
      if (crop.y >= 0 && crop.y <= VH - H) tops.push(crop.y);
      for (const T of tops) {
        const B = T + H;
        if (fits && (T > rect.y + 0.5 || B < rect.y + rect.h - 0.5)) continue;
        let cost = base + edge(hcost[Math.round(T)]) + edge(hcost[Math.min(VH, Math.round(B))]) + topWeight * Math.abs(T - crop.y);
        // Keep the target clear of the caption band, where it can be (cropFor's rule).
        if (safe && fits && rect.x < L + W * CAPTION_BAND.w && rect.h + 48 <= H * (1 - CAPTION_BAND.h)) {
          const over = rect.y + rect.h - (T + H * (1 - CAPTION_BAND.h));
          if (over > 0) cost += 3 * over;
        }
        if (cost < best.cost) best = { cost, x: L, y: T, w: W };
      }
      // The crop resting on the bottom edge of the window is a candidate when it is close.
      const T = VH - H;
      if (T >= 0 && Math.abs(T - crop.y) <= vsearch && !(fits && (T > rect.y + 0.5 || VH < rect.y + rect.h - 0.5))) {
        const cost = base + edge(hcost[Math.round(T)]) + topWeight * Math.abs(T - crop.y);
        if (cost < best.cost) best = { cost, x: L, y: T, w: W };
      }
    }
  }
  return { x: Math.round(best.x * 100) / 100, y: Math.round(best.y * 100) / 100, w: Math.round(best.w * 100) / 100, cost: Math.round(best.cost) };
}

export class Director {
  constructor(page, rec, { seed = 7 } = {}) {
    this.page = page;
    this.rec = rec;
    this.rand = mulberry32(seed);
    this.pos = { x: 1180, y: 760 };
    this.scenes = [];
    this.current = null;
    /** Line-box captures still running (see camera()). */
    this.pending = [];
  }

  /** Wait for every pending line-box capture; call before the recorder stops. */
  async flush() {
    await Promise.all(this.pending);
  }

  jitter(base, spread) {
    return base + (this.rand() * 2 - 1) * spread;
  }

  async wait(ms) {
    await sleep(ms);
  }

  // ── Pointer ────────────────────────────────────────────────────
  // The pointer is drawn in post from `rec.point()` samples and the
  // "ptr:*" marks; only during a drag does the page draw it (see drag()).

  /** Move the real mouse and record the pointer position. */
  async rawMove(x, y, jump = false) {
    await this.page.mouse.move(x, y);
    this.pos = { x, y };
    this.rec.point(x, y, jump);
  }

  /** Put the pointer somewhere without an animated path (off camera). */
  async warp(x, y) {
    await this.rawMove(x, y, true);
    await this.page.evaluate(([x, y]) => window.__trailer.cursorTo(x, y), [x, y]);
  }

  showCursor(visible = true) {
    this.rec.mark(visible ? "ptr:show" : "ptr:hide");
  }

  async mouseTo(x, y, { duration, onStep } = {}) {
    const from = { ...this.pos };
    const dx = x - from.x;
    const dy = y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const ms = duration ?? Math.max(300, Math.min(950, 240 + dist * 0.5));
    // Curve the path a little, like a wrist does.
    const bend = (this.rand() < 0.5 ? -1 : 1) * Math.min(90, dist * this.jitter(0.09, 0.04));
    const nx = -dy / dist;
    const ny = dx / dist;
    const c1 = { x: from.x + dx * 0.3 + nx * bend, y: from.y + dy * 0.3 + ny * bend };
    const c2 = { x: from.x + dx * 0.72 + nx * bend * 0.55, y: from.y + dy * 0.72 + ny * bend * 0.55 };
    const t0 = Date.now();
    this.rec.point(from.x, from.y);
    for (;;) {
      const elapsed = Date.now() - t0;
      const u = Math.min(1, elapsed / ms);
      const t = easeInOutCubic(u);
      const mt = 1 - t;
      const px = mt * mt * mt * from.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * x;
      const py = mt * mt * mt * from.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * y;
      await this.rawMove(px, py);
      if (onStep) await onStep(px, py);
      if (u >= 1) break;
      await sleep(Math.max(0, 16 - ((Date.now() - t0) % 16)));
    }
    this.rec.motion(t0 / 1000, Date.now() / 1000);
  }

  /** Resolve a target (locator, {x,y} or [x,y]) to a point; `at` = fraction of the box. */
  async point(target, { at = [0.5, 0.5], dx = 0, dy = 0 } = {}) {
    if (Array.isArray(target)) return { x: target[0] + dx, y: target[1] + dy };
    if (typeof target.x === "number" && typeof target.y === "number" && !target.boundingBox) return { x: target.x + dx, y: target.y + dy };
    await target.waitFor({ state: "visible", timeout: 10_000 });
    const box = await target.boundingBox();
    if (!box) throw new Error(`No bounding box for ${target}`);
    return { x: box.x + box.width * at[0] + dx, y: box.y + box.height * at[1] + dy };
  }

  async moveTo(target, opts = {}) {
    const p = await this.point(target, opts);
    await this.mouseTo(p.x, p.y, opts);
    return p;
  }

  async down() {
    this.rec.mark("ptr:down", { x: this.pos.x, y: this.pos.y });
    await this.page.mouse.down();
  }

  async up() {
    this.rec.mark("ptr:up");
    await this.page.mouse.up();
  }

  async click(target, opts = {}) {
    await this.moveTo(target, opts);
    await sleep(this.jitter(opts.settle ?? 110, 30));
    await this.down();
    await sleep(this.jitter(80, 15));
    await this.up();
    await sleep(opts.after ?? 120);
  }

  /** Click into a text field, then move the pointer off the line, so it never covers what is typed. */
  async clickToType(target, { away = [30, 36], ...opts } = {}) {
    await this.click(target, { after: 60, ...opts });
    await this.mouseTo(this.pos.x + away[0], this.pos.y + away[1], { duration: 260 });
  }

  /**
   * Hand the pointer to the page (true) or back to post (false). Both are
   * drawn for a moment at the same spot, so the hand-over is invisible.
   */
  async pagePointer(on) {
    if (on) {
      await this.page.evaluate(([x, y]) => {
        window.__trailer.cursorTo(x, y);
        window.__trailer.showCursor(true);
      }, [this.pos.x, this.pos.y]);
      await sleep(120);
      this.rec.mark("ptr:page-on");
    } else {
      this.rec.mark("ptr:page-off");
      await sleep(120);
      await this.page.evaluate(() => window.__trailer.showCursor(false));
    }
  }

  /** Native HTML5 drag from one target to another, with a lifted ghost copy; the page draws the pointer meanwhile. */
  async drag(from, to, { selector, duration = 900 } = {}) {
    const a = await this.moveTo(from);
    await sleep(120);
    await this.pagePointer(true);
    await this.down();
    await this.page.evaluate(([x, y, s]) => window.__trailer.ghostStart(x, y, s), [a.x, a.y, selector || null]);
    await sleep(90);
    const b = await this.point(to);
    await this.mouseTo(b.x, b.y, {
      duration,
      onStep: (x, y) => this.page.evaluate(([x, y]) => window.__trailer.cursorTo(x, y), [x, y]),
    });
    await sleep(140);
    await this.up();
    await this.page.evaluate(() => window.__trailer.ghostEnd());
    await this.page.evaluate(([x, y]) => window.__trailer.cursorTo(x, y), [b.x, b.y]);
    await sleep(160);
    await this.pagePointer(false);
  }

  // ── Keyboard ───────────────────────────────────────────────────

  async type(text, { speed = 1, pauses = true, minDelay = 18 } = {}) {
    for (const ch of text) {
      await this.page.keyboard.type(ch);
      let ms = this.jitter(58, 26);
      if (ch === " ") ms += 22;
      if (/[.,:;!?]/.test(ch)) ms += 90;
      if (pauses && this.rand() < 0.04) ms += 170;
      await sleep(Math.max(minDelay, ms / speed));
    }
  }

  /** Press a shortcut; render.mjs shows it as key caps, e.g. press("Meta+K"). */
  async press(combo, { show = true, hold = 1100 } = {}) {
    if (show) {
      const order = ["Control", "Alt", "Shift", "Meta"];
      const parts = combo.split("+");
      const mods = parts.filter((k) => order.includes(k)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
      const rest = parts.filter((k) => !order.includes(k));
      const caps = [...mods, ...rest].map((k) => KEY_GLYPHS[k] || (k.length === 1 ? k.toUpperCase() : k));
      this.rec.mark("keys", { caps, hold });
      await sleep(140);
    }
    await this.page.keyboard.press(combo);
  }

  // ── Camera ─────────────────────────────────────────────────────

  /** Bounding box (CSS px) of a locator, a list of locators (their union) or a plain {x, y, w, h}. */
  async rectOf(target) {
    const list = Array.isArray(target) ? target : [target];
    let box = null;
    for (const t of list) {
      let b;
      if (t && typeof t.boundingBox === "function") {
        try {
          await t.waitFor({ state: "visible", timeout: 5_000 });
        } catch {
          console.warn(`  ! camera target not visible, framing without it: ${t}`);
          continue;
        }
        const r = await t.boundingBox();
        if (!r) continue;
        b = { x: r.x, y: r.y, w: r.width, h: r.height };
      } else if (t && typeof t.w === "number") {
        b = t;
      } else continue;
      if (!box) box = { ...b };
      else {
        const x1 = Math.max(box.x + box.w, b.x + b.w);
        const y1 = Math.max(box.y + box.h, b.y + b.h);
        box.x = Math.min(box.x, b.x);
        box.y = Math.min(box.y, b.y);
        box.w = x1 - box.x;
        box.h = y1 - box.y;
      }
    }
    return box;
  }

  /**
   * Move the (post-production) camera so it frames `target`; `null` shows the
   * whole window. `dur` is the eased move in seconds (0 = cut). Unless
   * `snap` is false, the page's line boxes go into the mark and render.mjs
   * moves the crop's edges off any text they would cut (snapCrop).
   */
  async camera(target, { dur = 0.85, snap = true, ...opts } = {}) {
    const rect = target ? await this.rectOf(target) : null;
    const crop = cropFor(rect, opts);
    const data = { ...crop, dur };
    if (rect && snap) {
      // The page's line boxes as they are when the camera arrives (a view that
      // just opened may still be laying out), captured without holding up the take.
      const capture = sleep(Math.max(300, dur * 1000))
        .then(() => this.page.evaluate(() => window.__trailer.textBoxes()))
        .then((boxes) => {
          data.snap.boxes = boxes.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h), b.weight]);
        })
        .catch(() => {});
      this.pending.push(capture);
      data.snap = {
        rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) },
        opts: {
          maxZoom: Math.max(opts.maxZoom ?? FRAME_ZOOM, opts.zoom ?? 0),
          minZoom: opts.minZoom ?? 1,
          safe: opts.safe ?? true,
          lockX: !!opts.lockX,
          vsearch: opts.vsearch ?? 40,
        },
        boxes: null,
      };
    }
    this.rec.mark("cam", data);
    return crop;
  }

  // ── Captions, beats and scenes ─────────────────────────────────

  caption(kicker, text, where) {
    this.rec.mark("cap", { kicker, text, where: where || null });
  }

  hideCaption() {
    this.rec.mark("cap-hide");
  }

  /** A named moment render.mjs can cut around (e.g. "ai-answered"). */
  beat(name) {
    this.rec.mark(`beat:${name}`);
  }

  /**
   * One scene: `setup` runs off camera, then the camera cuts to the scene's
   * opening framing, the scene is marked and `action` runs. The caption
   * fades in after `captionDelay` ms — or when the action calls
   * `showCaption()` (captionDelay: null), i.e. once its subject is on
   * screen — and fades out before the end mark, so a cut never lands on a
   * half-visible chip.
   */
  async scene(name, { caption, setup, camera = null, tail = 450, captionDelay = 260 } = {}, action) {
    if (setup) await setup();
    // `camera`: "keep" continues the previous framing, null cuts to the whole
    // window, { target, ...cropFor options } cuts to that framing.
    if (camera !== "keep") {
      const opening = typeof camera === "function" ? await camera() : camera;
      if (opening) await this.camera(opening.target, { ...opening, dur: 0 });
      else await this.camera(null, { dur: 0 });
    }
    await sleep(150);
    this.rec.mark(`scene:${name}:start`);
    const started = Date.now();
    this.current = name;
    let shown = false;
    const showCaption = () => {
      if (caption && !shown) this.caption(caption[0], caption[1], caption[2]);
      shown = true;
    };
    if (caption && captionDelay !== null) {
      await sleep(captionDelay);
      showCaption();
    }
    await action({ showCaption });
    if (caption && shown) this.hideCaption();
    await sleep(tail);
    this.rec.mark(`scene:${name}:end`);
    this.scenes.push({ name, seconds: (Date.now() - started) / 1000 });
    console.log(`  · ${name.padEnd(12)} ${((Date.now() - started) / 1000).toFixed(1)} s`);
    this.current = null;
  }

  clip(name, edge) {
    this.rec.mark(`clip:${name}:${edge}`);
  }
}
