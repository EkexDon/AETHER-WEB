// Captions and key caps for post-production. Chromium renders each one as a
// transparent 1920×1200 PNG (the 1440×900 layout at 4/3 scale, the same
// size as the trailer), which render.mjs fades and slides over the footage.
// Doing this after the camera crop keeps them the same size and place in
// every shot.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { TRAILER_DIR, VIEWPORT, launchBrowser } from "./env.mjs";

export const OUT_W = 1920;
export const OUT_H = 1200;

const FONTS = pathToFileURL(path.join(TRAILER_DIR, "cards", "fonts")).href;

const CSS = `
@font-face { font-family: "IBM Plex Sans Variable"; src: url("${FONTS}/ibm-plex-sans-latin-wght-normal.woff2") format("woff2"); font-weight: 100 700; }
@font-face { font-family: "JetBrains Mono Variable"; src: url("${FONTS}/jetbrains-mono-latin-wght-normal.woff2") format("woff2"); font-weight: 100 800; }
* { box-sizing: border-box; margin: 0; }
html, body { width: ${VIEWPORT.width}px; height: ${VIEWPORT.height}px; background: transparent; overflow: hidden; }
body { -webkit-font-smoothing: antialiased; }
.caption { position: absolute; left: 76px; bottom: 60px; display: flex; align-items: center; gap: 16px;
  padding: 15px 24px 15px 20px; border-radius: 12px; max-width: 1180px; white-space: nowrap;
  background: rgba(24, 24, 22, 0.93); border: 1px solid rgba(236, 235, 230, 0.12);
  box-shadow: inset 0 1px 0 rgba(236, 235, 230, 0.05), 0 2px 6px rgba(10, 10, 9, 0.24), 0 14px 36px rgba(10, 10, 9, 0.32), 0 32px 80px rgba(10, 10, 9, 0.24);
  color: #ecebe6; font: 500 23px/1.3 "IBM Plex Sans Variable", system-ui, sans-serif; letter-spacing: -0.012em; }
.caption .kicker { font: 600 12px/1 "JetBrains Mono Variable", ui-monospace, monospace; letter-spacing: 0.09em; text-transform: uppercase;
  color: #3fb0a3; padding-right: 16px; border-right: 1px solid rgba(236, 235, 230, 0.16); }
.keys { position: absolute; left: 76px; bottom: 136px; display: flex; gap: 7px; }
.key { min-width: 40px; height: 40px; padding: 0 12px; display: grid; place-items: center; border-radius: 8px;
  background: rgba(24, 24, 22, 0.94); border: 1px solid rgba(236, 235, 230, 0.14);
  box-shadow: inset 0 -2px 0 rgba(10, 10, 9, 0.35), inset 0 1px 0 rgba(236, 235, 230, 0.06), 0 2px 4px rgba(10, 10, 9, 0.25), 0 10px 24px rgba(10, 10, 9, 0.3);
  color: #ecebe6; font: 600 18px/1 "JetBrains Mono Variable", ui-monospace, monospace; }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const styleOf = (where) =>
  where ? Object.entries(where).map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${v}`).join("; ") : "";

export function overlayKey(item) {
  return item.kind === "cap" ? `cap:${item.kicker}|${item.text}|${JSON.stringify(item.where || null)}` : `keys:${item.caps.join("+")}`;
}

function markup(item) {
  if (item.kind === "cap") {
    const kicker = item.kicker ? `<span class="kicker">${esc(item.kicker)}</span>` : "";
    return `<div class="caption" style="${styleOf(item.where)}">${kicker}<span class="text">${esc(item.text)}</span></div>`;
  }
  return `<div class="keys">${item.caps.map((k) => `<div class="key">${esc(k)}</div>`).join("")}</div>`;
}

/**
 * Render every distinct caption / key-cap set to `dir`; returns key → PNG path.
 * Existing files are reused (the name is a hash of the content).
 */
export async function renderOverlays(items, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const byKey = new Map();
  for (const it of items) byKey.set(overlayKey(it), it);
  const out = new Map();
  const todo = [];
  for (const [key, it] of byKey) {
    let h = 2166136261;
    const seed = CSS + key;
    for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
    const file = path.join(dir, `${it.kind}-${h.toString(16).padStart(8, "0")}.png`);
    out.set(key, file);
    if (!fs.existsSync(file)) todo.push({ it, file });
  }
  if (todo.length) {
    const browser = await launchBrowser({ forceScale: null });
    try {
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: OUT_W / VIEWPORT.width });
      const page = await ctx.newPage();
      // A file:// page, so it may load the bundled fonts from cards/fonts.
      const html = path.join(dir, "overlay.html");
      fs.writeFileSync(html, `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${CSS}</style></head><body><div id="stage"></div></body></html>`);
      await page.goto(pathToFileURL(html).href);
      for (const { it, file } of todo) {
        await page.evaluate((html) => (document.getElementById("stage").innerHTML = html), markup(it));
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: file, omitBackground: true });
      }
      await ctx.close();
    } finally {
      await browser.close();
    }
  }
  return out;
}

// ── Pointer sprites ────────────────────────────────────────────────
// The pointer is drawn in post onto the 2x capture (before the camera), so
// it scales with the camera exactly like the page it points at. Same look as
// the in-page pointer in overlay.js (used while a drag runs).

/** Sprite canvas in CSS px; the pointer's hot spot is its centre. */
export const SPRITE = 64;
export const RIPPLE_FRAMES = 17; // 560 ms at 30 fps
const ACCENT = "#3fb0a3";

const POINTER_CSS = `
* { box-sizing: border-box; margin: 0; }
html, body { width: ${SPRITE}px; height: ${SPRITE}px; background: transparent; overflow: hidden; }
.dot { position: absolute; left: ${SPRITE / 2 - 9}px; top: ${SPRITE / 2 - 9}px; width: 18px; height: 18px; border-radius: 50%;
  background: rgba(240, 238, 232, 0.94); border: 1.5px solid rgba(19, 19, 18, 0.62);
  box-shadow: 0 0 0 0.5px rgba(10,10,9,0.35), 0 1px 2px rgba(10,10,9,0.35), 0 6px 16px rgba(10,10,9,0.30); }
.dot.down { transform: scale(0.78); background: rgba(228, 226, 219, 0.98); }
.ripple { position: absolute; left: ${SPRITE / 2 - 9}px; top: ${SPRITE / 2 - 9}px; width: 18px; height: 18px; border-radius: 50%;
  border: 2px solid ${ACCENT}; opacity: 0.85; }
`;

/**
 * Render the pointer (up and pressed) and the click ripple's frames as
 * transparent PNGs at the capture scale. Returns { dot, down, ripple: "…/ripple-%02d.png" }.
 */
export async function renderPointerSprites(dir, scale) {
  fs.mkdirSync(dir, { recursive: true });
  let h = 2166136261;
  for (let i = 0; i < POINTER_CSS.length; i++) h = Math.imul(h ^ POINTER_CSS.charCodeAt(i), 16777619) >>> 0;
  const tag = `${h.toString(16).padStart(8, "0")}-${scale}x`;
  const out = {
    dot: path.join(dir, `pointer-${tag}.png`),
    down: path.join(dir, `pointer-down-${tag}.png`),
    ripple: path.join(dir, `ripple-${tag}-%02d.png`),
  };
  if (fs.existsSync(out.dot) && fs.existsSync(out.down) && fs.existsSync(out.ripple.replace("%02d", String(RIPPLE_FRAMES - 1).padStart(2, "0")))) return out;
  const browser = await launchBrowser({ forceScale: null });
  try {
    const ctx = await browser.newContext({ viewport: { width: SPRITE, height: SPRITE }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await page.setContent(`<!doctype html><html><head><style>${POINTER_CSS}</style></head><body><div id="el"></div></body></html>`);
    const shot = async (html, file) => {
      await page.evaluate((h) => (document.getElementById("el").innerHTML = h), html);
      await page.screenshot({ path: file, omitBackground: true });
    };
    await shot(`<div class="dot"></div>`, out.dot);
    await shot(`<div class="dot down"></div>`, out.down);
    // The in-page ripple used cubic-bezier(0.16, 1, 0.3, 1) over 560 ms: let the browser evaluate it.
    await page.evaluate(() => (document.getElementById("el").innerHTML = `<div class="ripple"></div>`));
    for (let i = 0; i < RIPPLE_FRAMES; i++) {
      await page.evaluate(
        ([t, total]) => {
          const el = document.querySelector(".ripple");
          el.getAnimations().forEach((a) => a.cancel());
          const a = el.animate([{ transform: "scale(1)", opacity: 0.85 }, { transform: "scale(2.9)", opacity: 0 }], {
            duration: total,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            fill: "forwards",
          });
          a.pause();
          a.currentTime = t;
        },
        [(i * 1000) / 30, 560]
      );
      await page.screenshot({ path: out.ripple.replace("%02d", String(i).padStart(2, "0")), omitBackground: true });
    }
    await ctx.close();
  } finally {
    await browser.close();
  }
  return out;
}
