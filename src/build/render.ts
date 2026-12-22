/** Build-time HTML fragments of the landing page, from `src/content/data.ts`. */

import { BOUNDARY, DAY, EVENING, PICTURES, PLACES, type Picture, type PictureId, type Stop } from "../content/data.ts";
import { escapeHtml } from "../lib/format.ts";
import { shortcutKeys } from "../lib/shortcuts.ts";

export interface RenderContext {
  /** Public base path, always ending in "/". */
  base: string;
}

const srcset = (ctx: RenderContext, id: PictureId): string =>
  (PICTURES[id] as Picture).widths.map((w) => `${ctx.base}pictures/${id}-${w}.webp ${w}w`).join(", ");

/** A picture of the app; phones get the narrower view, where text stays readable. */
export function picture(ctx: RenderContext, id: PictureId, phone: PictureId, alt: string, options: { sizes: string; eager?: boolean }): string {
  const { width, height, widths } = PICTURES[id] as Picture;
  const small = PICTURES[phone] as Picture;
  const loading = options.eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  return `<picture>
        <source media="(max-width: 700px)" srcset="${srcset(ctx, phone)}" sizes="calc(100vw - 40px)" width="${small.width}" height="${small.height}">
        <img src="${ctx.base}pictures/${id}-${widths[Math.min(1, widths.length - 1)]}.webp" srcset="${srcset(ctx, id)}" sizes="${options.sizes}" width="${width}" height="${height}" alt="${escapeHtml(alt)}" ${loading} decoding="async">
      </picture>`;
}

/** One key cap group, written for macOS; the browser rewrites it for other systems. */
export function kbd(shortcut: string): string {
  const keys = shortcutKeys(shortcut, true);
  return `<kbd class="keys" data-shortcut="${escapeHtml(shortcut)}">${keys.map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join("")}</kbd>`;
}

function stop(ctx: RenderContext, item: Stop): string {
  return `<li class="stop">
      <p class="stop-time"><time datetime="${item.time}">${item.time}</time></p>
      <div class="stop-body">
        <h3>${escapeHtml(item.title)}</h3>
        <p class="stop-text">${escapeHtml(item.text)}</p>
        <figure class="plate">${picture(ctx, item.picture, item.phone, item.alt, { sizes: "(min-width: 1360px) 980px, (min-width: 900px) 74vw, calc(100vw - 48px)" })}</figure>
      </div>
    </li>`;
}

const stops = (ctx: RenderContext, items: Stop[]): string => `<ol class="stops">${items.map((s) => stop(ctx, s)).join("\n")}</ol>`;

/** Fragments for the page templates, by name. */
export function renderFragments(ctx: RenderContext): Record<string, string> {
  return {
    hero: picture(ctx, "hero", "hero", "AETHER with a note about shortest paths on the left and the matching Python file on the right", {
      sizes: "(min-width: 1360px) 1280px, calc(100vw - 48px)",
      eager: true,
    }),
    day: stops(ctx, DAY),
    evening: stops(ctx, EVENING),
    boundary: `<dl class="rows">${BOUNDARY.map((r) => `<div><dt>${escapeHtml(r.what)}</dt><dd>${escapeHtml(r.where)}</dd></div>`).join("")}</dl>`,
    places: `<table class="places">
        <thead><tr><th scope="col">Place</th><th scope="col">What is in it</th><th scope="col">Shortcut</th></tr></thead>
        <tbody>${PLACES.map((p) => `<tr><th scope="row">${escapeHtml(p.name)}</th><td>${p.views.map(escapeHtml).join(", ")}</td><td>${kbd(p.shortcut)}</td></tr>`).join("")}</tbody>
      </table>`,
  };
}
