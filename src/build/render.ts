/**
 * Build-time HTML fragments. The pages are static HTML; the parts that
 * depend on which media files exist (hero loop, trailer, feature clips) are
 * rendered here from the media manifest so no visitor ever requests a file
 * that is not there, and every frame has its final size before it loads.
 */

import { SCREENS, SCREEN_SIZE, SHORTCUTS, TOUR, WORKSPACES, type ScreenKey } from "../content/data.ts";
import { escapeHtml, formatBytes, formatDuration } from "../lib/format.ts";
import { MediaLibrary, type MediaFile, type VideoSet } from "../lib/media.ts";
import { shortcutKeys } from "../lib/shortcuts.ts";

export interface RenderContext {
  /** Public base path, always ending in "/". */
  base: string;
  media: MediaLibrary;
}

const attr = escapeHtml;

export function mediaUrl(ctx: RenderContext, file: MediaFile): string {
  return `${ctx.base}media/${file.path}`;
}

export function screenSources(ctx: RenderContext, key: ScreenKey): { src: string; srcset: string } {
  const id = SCREENS[key].id;
  return {
    src: `${ctx.base}screens/${id}.webp`,
    srcset: `${ctx.base}screens/${id}-720.webp 720w, ${ctx.base}screens/${id}.webp 1440w`,
  };
}

interface ImgOptions {
  sizes: string;
  eager?: boolean;
  className?: string;
  alt?: string;
}

/** A tutorial screenshot as a responsive WebP image. */
export function screenImg(ctx: RenderContext, key: ScreenKey, opts: ImgOptions): string {
  const { src, srcset } = screenSources(ctx, key);
  const alt = opts.alt ?? SCREENS[key].alt;
  return `<img class="${attr(opts.className ?? "media-poster")}" src="${attr(src)}" srcset="${attr(srcset)}" sizes="${attr(opts.sizes)}" width="${SCREEN_SIZE.width}" height="${SCREEN_SIZE.height}" alt="${attr(alt)}" ${
    opts.eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'
  } decoding="async">`;
}

/** The poster for a video set: the recorder's JPEG when present, else the screenshot. */
export function posterImg(ctx: RenderContext, set: VideoSet | null, fallback: ScreenKey, opts: ImgOptions): string {
  if (set?.poster) {
    const w = set.poster.width ?? set.width;
    const h = set.poster.height ?? set.height;
    return `<img class="${attr(opts.className ?? "media-poster")}" src="${attr(mediaUrl(ctx, set.poster))}" width="${w}" height="${h}" alt="${attr(
      opts.alt ?? SCREENS[fallback].alt,
    )}" ${opts.eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  }
  return screenImg(ctx, fallback, opts);
}

/** Data attributes that let the client attach sources lazily. */
function videoSources(ctx: RenderContext, set: VideoSet): string {
  const parts: string[] = [];
  if (set.webm) parts.push(`data-webm="${attr(mediaUrl(ctx, set.webm))}"`);
  if (set.mp4) parts.push(`data-mp4="${attr(mediaUrl(ctx, set.mp4))}"`);
  return parts.join(" ");
}

function aspect(set: VideoSet | null): string {
  const w = set?.width ?? SCREEN_SIZE.width;
  const h = set?.height ?? SCREEN_SIZE.height;
  return `aspect-ratio: ${w} / ${h}`;
}

/** One key cap group, rendered for macOS; the client re-renders it for other systems. */
export function kbd(shortcut: string, className = "keys"): string {
  const keys = shortcutKeys(shortcut, true);
  return `<kbd class="${attr(className)}" data-shortcut="${attr(shortcut)}">${keys.map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join("")}</kbd>`;
}

/** Prose from data.ts: escaped, with `code` and {shortcut} tokens. */
export function prose(text: string): string {
  return text
    .split(/(`[^`]+`|\{[a-z0-9+]+\})/g)
    .map((part) => {
      if (/^`[^`]+`$/.test(part)) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      if (/^\{[a-z0-9+]+\}$/.test(part)) return kbd(part.slice(1, -1), "keys keys-inline");
      return escapeHtml(part);
    })
    .join("");
}

/** A macOS-style window around a media body. */
export function windowFrame(body: string, title = "AETHER-OS", className = ""): string {
  return `<div class="window ${attr(className)}">
  <div class="window-bar" aria-hidden="true"><span class="window-lights"><i></i><i></i><i></i></span><span class="window-title">${escapeHtml(title)}</span></div>
  ${body}
</div>`;
}

/* ── Hero ─────────────────────────────────────────────────────────── */

export function renderHeroMedia(ctx: RenderContext): string {
  const set = ctx.media.video("hero-loop");
  const sizes = "(min-width: 1100px) 62vw, 100vw";
  const poster = posterImg(ctx, set, "hero", { sizes, eager: true });
  const video = set
    ? `<video class="media-video" muted loop playsinline disablepictureinpicture disableremoteplayback preload="none" aria-hidden="true" tabindex="-1" ${videoSources(ctx, set)}></video>`
    : "";
  const body = `<div class="window-body media" data-media="hero" data-autoplay="loop" style="${aspect(set)}">${poster}${video}</div>`;
  return windowFrame(body, "AETHER-OS", "window-hero");
}

/* ── Trailer ──────────────────────────────────────────────────────── */

export function renderTrailer(ctx: RenderContext): string {
  const set = ctx.media.video("trailer");
  if (!set) return "";
  const duration = formatDuration(set.duration);
  const heading = duration ? `The whole app in ${duration}.` : "The whole app, in motion.";
  const poster = posterImg(ctx, set, "hero", { sizes: "(min-width: 1280px) 1200px, 100vw", alt: "" });
  const data = [
    set.webm ? `data-webm="${attr(mediaUrl(ctx, set.webm))}"` : "",
    set.mp4 ? `data-mp4="${attr(mediaUrl(ctx, set.mp4))}"` : "",
    set.poster ? `data-poster="${attr(mediaUrl(ctx, set.poster))}"` : "",
    set.captions ? `data-captions="${attr(mediaUrl(ctx, set.captions))}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const mp4 = set.mp4 ?? set.webm;
  const gif = ctx.media.get("aether-os-demo.gif");
  const kit = [
    mp4 ? `<a href="${attr(mediaUrl(ctx, mp4))}" download>Trailer (${mp4.path.endsWith(".mp4") ? "MP4" : "WebM"}${mp4.bytes ? `, ${formatBytes(mp4.bytes)}` : ""})</a>` : "",
    gif ? `<a href="${attr(mediaUrl(ctx, gif))}" download>Demo GIF${gif.bytes ? ` (${formatBytes(gif.bytes)})` : ""}</a>` : "",
  ].filter(Boolean);

  return `<section class="section trailer" id="trailer" aria-labelledby="trailer-title">
  <div class="container">
    <header class="trailer-head">
      <div>
        <p class="eyebrow">Trailer</p>
        <h2 id="trailer-title" class="h-display">${escapeHtml(heading)}</h2>
      </div>
      <p class="lede">Recorded from the app itself — the browser preview with its demo vault. Launcher, notes, agent, graph, tasks, IDE, plugins and themes, no mockups.</p>
    </header>
    <div class="trailer-stage media" data-trailer style="${aspect(set)}">
      ${poster}
      <div class="trailer-scrim" aria-hidden="true"></div>
      <button class="play" type="button" data-trailer-play ${data} aria-label="Play the trailer${duration ? `, ${duration}` : ""}">
        <span class="play-icon" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.4-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5Z" fill="currentColor"/></svg></span>
        <span>Play the tour</span>${duration ? `<span class="play-time">${duration}</span>` : ""}
      </button>
      <noscript>${mp4 ? `<a class="play" href="${attr(mediaUrl(ctx, mp4))}">Watch the trailer</a>` : ""}</noscript>
    </div>
    ${kit.length ? `<p class="media-kit"><span>Media kit:</span> ${kit.join(' <span aria-hidden="true">·</span> ')}</p>` : ""}
  </div>
</section>`;
}

/* ── Feature tour ─────────────────────────────────────────────────── */

export function renderTour(ctx: RenderContext): string {
  const tabs = TOUR.map((item, i) => {
    const selected = i === 0;
    return `<button class="tour-tab" type="button" role="tab" id="tour-tab-${item.clip}" aria-controls="tour-panel" aria-selected="${selected}" tabindex="${
      selected ? 0 : -1
    }" data-clip="${item.clip}">
        <span class="tour-tab-head"><span class="tour-tab-title">${escapeHtml(item.title)}</span>${item.shortcut ? kbd(item.shortcut) : ""}</span>
        <span class="tour-tab-summary">${escapeHtml(item.summary)}</span>
        <span class="tour-progress" aria-hidden="true"><span></span></span>
      </button>`;
  }).join("\n      ");

  const stack = TOUR.map((item, i) => {
    const set = ctx.media.video(`clips/${item.clip}`);
    const poster = posterImg(ctx, set, item.screen, { sizes: "(min-width: 1100px) 60vw, 100vw" });
    const video = set
      ? `<video class="media-video" muted playsinline disablepictureinpicture disableremoteplayback preload="none" aria-hidden="true" tabindex="-1" ${videoSources(ctx, set)}></video>`
      : "";
    return `<div class="tour-media media" data-clip="${item.clip}" data-has-video="${set ? "true" : "false"}"${i === 0 ? "" : " hidden"}>${poster}${video}</div>`;
  }).join("\n        ");

  const details = TOUR.map(
    (item, i) => `<p class="tour-detail" data-clip="${item.clip}"${i === 0 ? "" : " hidden"}>${prose(item.detail)}</p>`,
  ).join("\n      ");

  const firstSet = ctx.media.video(`clips/${TOUR[0]?.clip ?? "launcher"}`);
  const body = `<div class="window-body tour-stack" style="${aspect(firstSet)}">
        ${stack}
        <button class="tour-play" type="button" data-tour-play hidden><span aria-hidden="true">▶</span> Play clip</button>
      </div>`;

  return `<div class="tour" data-tour>
    <div class="tour-list" role="tablist" aria-orientation="vertical" aria-label="Features">
      ${tabs}
    </div>
    <div class="tour-stage" id="tour-panel" role="tabpanel" aria-labelledby="tour-tab-${TOUR[0]?.clip ?? "launcher"}">
      ${windowFrame(body, "AETHER-OS", "window-tour")}
      ${details}
    </div>
  </div>`;
}

/* ── Lists ────────────────────────────────────────────────────────── */

export function renderWorkspaceIndex(): string {
  return WORKSPACES.map(
    (group) => `<div class="ws-group ws-group-${group.group.toLowerCase().replace(/[^a-z]+/g, "-")}">
      <h3 class="ws-group-title">${escapeHtml(group.group)} <span class="ws-count">${group.items.length}</span></h3>
      <ul class="ws-list">
        ${group.items
          .map(
            (w) =>
              `<li><span class="ws-name">${escapeHtml(w.name)}</span><span class="ws-what">${escapeHtml(w.what)}</span>${w.shortcut ? kbd(w.shortcut) : ""}</li>`,
          )
          .join("\n        ")}
      </ul>
    </div>`,
  ).join("\n    ");
}

export function renderShortcutGrid(): string {
  return `<ul class="shortcut-list" data-shortcut-list>
    ${SHORTCUTS.map(
      (s) =>
        `<li class="shortcut-row${s.demo ? " is-demo" : ""}" data-keys="${attr(s.keys)}">${kbd(s.keys, "keys keys-lg")}<span class="shortcut-action">${escapeHtml(
          s.action,
        )}</span></li>`,
    ).join("\n    ")}
    <li class="shortcut-row" data-keys="mod+1"><kbd class="keys keys-lg" data-shortcut="mod+1" data-range="1–9"><kbd>⌘</kbd><kbd>1–9</kbd></kbd><span class="shortcut-action">Jump to one of the first nine workspaces</span></li>
  </ul>`;
}

/** Placeholder map for the page templates. */
export function renderFragments(ctx: RenderContext): Record<string, string> {
  return {
    "hero-media": renderHeroMedia(ctx),
    trailer: renderTrailer(ctx),
    tour: renderTour(ctx),
    workspaces: renderWorkspaceIndex(),
    shortcuts: renderShortcutGrid(),
    // Shown zoomed in on the dialog (see .media-zoom), so ask for the full-width file.
    "screen:agent-approval": screenImg(ctx, "agentApproval", { sizes: "(min-width: 720px) 1440px, 100vw" }),
    "screen:sync": screenImg(ctx, "sync", { sizes: "(min-width: 1100px) 40vw, 100vw" }),
  };
}
