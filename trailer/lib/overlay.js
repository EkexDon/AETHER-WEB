// Injected into every recorded page (addInitScript). The pointer, its click
// ripples, captions and key caps are drawn in post by render.mjs from the
// recorded input (so the pointer moves at a steady 30 fps even when the
// screencast delivers fewer frames). This layer only draws what has to stay
// glued to the page while it moves: during a drag the pointer and a lifted
// copy of the dragged card are drawn here, in the same frames as the content
// they move. Everything lives in one fixed layer outside React's root,
// ignores pointer events and changes nothing the app renders.
(() => {
  if (window.__trailer) return;
  const FONT_UI = '"IBM Plex Sans Variable", "IBM Plex Sans", -apple-system, system-ui, sans-serif';

  // Keep the dot in sync with POINTER_CSS in overlays.mjs (the post-drawn pointer must look identical).
  const css = `
  #__tr-layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483640; contain: layout style;
    font-family: var(--font-ui, ${FONT_UI}); font-size: 13px; line-height: 1.5; color: var(--color-fg-primary, #ecebe6); }
  #__tr-layer * { box-sizing: border-box; }
  #__tr-cursor { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; will-change: transform; z-index: 5; }
  #__tr-cursor.is-visible { opacity: 1; }
  #__tr-cursor .dot { position: absolute; left: -9px; top: -9px; width: 18px; height: 18px; border-radius: 50%;
    background: rgba(240, 238, 232, 0.94); border: 1.5px solid rgba(19, 19, 18, 0.62);
    box-shadow: 0 0 0 0.5px rgba(10,10,9,0.35), 0 1px 2px rgba(10,10,9,0.35), 0 6px 16px rgba(10,10,9,0.30); }
  #__tr-cursor.is-down .dot { transform: scale(0.78); background: rgba(228, 226, 219, 0.98); }

  #__tr-ghost { position: absolute; left: 0; top: 0; opacity: 0; transform-origin: 20% 20%;
    transition: opacity 120ms ease-out; z-index: 3; border-radius: 12px; overflow: hidden;
    background: var(--color-elevated, #1e1e1c); border: 1px solid var(--color-border-strong, rgba(236,235,230,0.16));
    box-shadow: 0 2px 6px rgba(10,10,9,0.25), 0 18px 40px rgba(10,10,9,0.40); }
  #__tr-ghost.is-visible { opacity: 0.96; }
  `;

  let layer, cursor, ghost;
  let ghostOffset = { x: 0, y: 0 };
  const pos = { x: -40, y: -40 };

  function install() {
    if (layer || !document.documentElement) return;
    const style = document.createElement("style");
    style.id = "__tr-style";
    style.textContent = css;
    layer = document.createElement("div");
    layer.id = "__tr-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = `<div id="__tr-cursor"><div class="dot"></div></div><div id="__tr-ghost"></div>`;
    document.documentElement.appendChild(style);
    document.documentElement.appendChild(layer);
    cursor = layer.querySelector("#__tr-cursor");
    ghost = layer.querySelector("#__tr-ghost");
    place(pos.x, pos.y);
  }

  function place(x, y) {
    pos.x = x;
    pos.y = y;
    if (!cursor) return;
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (ghost && ghost.classList.contains("is-visible")) {
      ghost.style.transform = `translate3d(${x - ghostOffset.x}px, ${y - ghostOffset.y}px, 0) rotate(-2.5deg)`;
    }
  }

  const onMove = (e) => place(e.clientX, e.clientY);
  window.addEventListener("mousemove", onMove, { capture: true, passive: true });
  window.addEventListener("pointermove", onMove, { capture: true, passive: true });
  window.addEventListener("dragover", onMove, { capture: true, passive: true });
  window.addEventListener(
    "mousedown",
    (e) => {
      place(e.clientX, e.clientY);
      if (cursor) cursor.classList.add("is-down");
    },
    { capture: true, passive: true }
  );
  window.addEventListener("mouseup", () => cursor && cursor.classList.remove("is-down"), { capture: true, passive: true });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
  else install();

  window.__trailer = {
    ensure: install,
    /** Show the in-page pointer (only while a drag runs; otherwise render.mjs draws it). */
    showCursor(visible = true) {
      install();
      cursor.classList.toggle("is-visible", visible);
    },
    cursorTo(x, y) {
      install();
      place(x, y);
    },
    /** Show a lifted copy of the element under (x, y) that follows the pointer while a native drag runs. */
    ghostStart(x, y, selector) {
      install();
      const hit = document.elementFromPoint(x, y);
      const src = (selector && hit && hit.closest(selector)) || hit;
      if (!src) return false;
      const r = src.getBoundingClientRect();
      const clone = src.cloneNode(true);
      clone.style.width = `${r.width}px`;
      clone.style.height = `${r.height}px`;
      clone.style.margin = "0";
      ghost.innerHTML = "";
      ghost.appendChild(clone);
      ghost.style.width = `${r.width}px`;
      ghostOffset = { x: x - r.left, y: y - r.top };
      ghost.classList.add("is-visible");
      place(x, y);
      return true;
    },
    ghostEnd() {
      install();
      ghost.classList.remove("is-visible");
      setTimeout(() => (ghost.innerHTML = ""), 200);
    },
    /**
     * Line boxes of the visible text (and of small controls), for the
     * camera: a crop edge should never run through a word. `weight` is lower
     * for content that is covered, or sits behind an open dialog or palette.
     */
    textBoxes() {
      const VW = innerWidth;
      const VH = innerHeight;
      const top = [...document.querySelectorAll("[role=dialog], .launcher")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 40 && r.height > 40 && getComputedStyle(el).visibility !== "hidden";
        })
        .pop();
      const out = [];
      // The part of the viewport an element can paint in: its overflow-clipping ancestors cut long
      // lines (ellipsis, scrolling lists) whose text rects would otherwise run past what is visible.
      const clips = new Map();
      const clipOf = (el) => {
        if (!el || el === document.body || el === document.documentElement) return { l: 0, t: 0, r: VW, b: VH };
        if (clips.has(el)) return clips.get(el);
        const up = clipOf(el.parentElement);
        const cs = getComputedStyle(el);
        let c = up;
        if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
          const r = el.getBoundingClientRect();
          c = {
            l: cs.overflowX !== "visible" ? Math.max(up.l, r.left) : up.l,
            r: cs.overflowX !== "visible" ? Math.min(up.r, r.right) : up.r,
            t: cs.overflowY !== "visible" ? Math.max(up.t, r.top) : up.t,
            b: cs.overflowY !== "visible" ? Math.min(up.b, r.bottom) : up.b,
          };
        }
        clips.set(el, c);
        return c;
      };
      const add = (raw, el) => {
        if (!el || el.closest("#__tr-layer")) return;
        const c = clipOf(el);
        const left = Math.max(raw.left, c.l);
        const right = Math.min(raw.right, c.r);
        const topY = Math.max(raw.top, c.t);
        const bottom = Math.min(raw.bottom, c.b);
        const r = { left, top: topY, width: right - left, height: bottom - topY, right, bottom };
        if (r.width < 1 || r.height < 1 || r.right < 0 || r.bottom < 0 || r.left > VW || r.top > VH) return;
        const cx = Math.min(VW - 1, Math.max(0, r.left + r.width / 2));
        const cy = Math.min(VH - 1, Math.max(0, r.top + r.height / 2));
        const hit = document.elementFromPoint(cx, cy);
        const visible = !!hit && (hit === el || el.contains(hit) || hit.contains(el));
        let weight = visible ? 1 : 0.2;
        if (top && !top.contains(el)) weight = Math.min(weight, 0.1);
        out.push({ x: r.left, y: r.top, w: r.width, h: r.height, weight });
      };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.nodeValue || !n.nodeValue.trim()) continue;
        const el = n.parentElement;
        if (!el || el.closest("#__tr-layer, script, style, noscript")) continue;
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) add(r, el);
      }
      for (const el of document.querySelectorAll("input, textarea, img, svg, [role=switch], [role=checkbox]")) {
        const r = el.getBoundingClientRect();
        if (r.width > 600 || r.height > 300) continue;
        add(r, el);
      }
      // Thin bars with a visible background or border (toolbars, rows, tabs, chips): an edge through one looks sloppy.
      const seeThrough = (c) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
      for (const el of document.body.querySelectorAll("*")) {
        const r = el.getBoundingClientRect();
        if (r.height < 14 || r.height > 64 || r.width < 60 || r.width > 720 || r.bottom < 0 || r.top > VH) continue;
        const cs = getComputedStyle(el);
        const bordered = ["Top", "Bottom", "Left", "Right"].some((k) => parseFloat(cs[`border${k}Width`]) > 0 && !seeThrough(cs[`border${k}Color`]));
        if (!bordered && seeThrough(cs.backgroundColor)) continue;
        const before = out.length;
        add(r, el);
        if (out.length > before) out[out.length - 1].weight *= 0.5;
      }
      return out;
    },
  };
})();
