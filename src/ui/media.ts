/**
 * Video behaviour. Sources live in data-webm / data-mp4 and are attached
 * only when a video is about to play, so nothing downloads before it is
 * near the viewport. Posters are real <img> elements (sized, lazy) and stay
 * visible until the first frame is on screen; with reduced motion or Data
 * Saver nothing plays by itself.
 */

import { videoSourceOrder } from "../lib/media.ts";
import { motionAllowed } from "./env.ts";

const SOURCE_TYPE = { mp4: "video/mp4", webm: 'video/webm; codecs="vp9"' } as const;

/** <source> elements in the order this browser should try them (MP4 first on Apple WebKit). */
function appendSources(video: HTMLVideoElement, urls: { mp4?: string | undefined; webm?: string | undefined }): boolean {
  let added = false;
  for (const format of videoSourceOrder(navigator.userAgent, navigator.maxTouchPoints)) {
    const src = urls[format];
    if (!src) continue;
    const source = document.createElement("source");
    source.src = src;
    source.type = SOURCE_TYPE[format];
    video.append(source);
    added = true;
  }
  return added;
}

function attachSources(video: HTMLVideoElement, preload: "auto" | "metadata" = "auto"): boolean {
  if (video.dataset.attached === "true") {
    if (preload === "auto" && video.preload !== "auto") video.preload = "auto";
    return true;
  }
  video.preload = preload;
  if (!appendSources(video, { mp4: video.dataset.mp4, webm: video.dataset.webm })) return false;
  video.dataset.attached = "true";
  video.load();
  return true;
}

/** Play muted, reveal on the first frame, fall back to the poster on any error. */
export async function playInline(video: HTMLVideoElement): Promise<boolean> {
  if (!attachSources(video)) return false;
  const frame = video.closest<HTMLElement>(".media");
  video.muted = true;
  video.playsInline = true;
  if (!video.dataset.bound) {
    video.dataset.bound = "true";
    video.addEventListener("playing", () => frame?.classList.add("is-playing"));
    video.addEventListener("error", () => frame?.classList.remove("is-playing"), true);
  }
  try {
    await video.play();
    return true;
  } catch {
    frame?.classList.remove("is-playing");
    return false;
  }
}

/* ── Hero loop ───────────────────────────────────────────────────── */

export function initHeroLoop(): void {
  const video = document.querySelector<HTMLVideoElement>('[data-media="hero"] video');
  if (!video || !motionAllowed() || !("IntersectionObserver" in window)) return;
  const start = () => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) void playInline(video);
          else if (!video.paused) video.pause();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(video);
  };
  // Let the poster (the LCP image) win the network first.
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

/* ── Trailer ─────────────────────────────────────────────────────── */

export function initTrailer(): void {
  const stage = document.querySelector<HTMLElement>("[data-trailer]");
  const button = stage?.querySelector<HTMLButtonElement>("[data-trailer-play]");
  if (!stage || !button) return;
  button.addEventListener("click", () => {
    const video = document.createElement("video");
    video.className = "trailer-video";
    video.controls = true;
    video.playsInline = true;
    video.preload = "auto";
    // The trailer has no audio track; muted also keeps play() allowed everywhere.
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("aria-label", "AETHER-OS trailer");
    if (button.dataset.poster) video.poster = button.dataset.poster;
    appendSources(video, { mp4: button.dataset.mp4, webm: button.dataset.webm });
    if (button.dataset.captions) {
      const track = document.createElement("track");
      track.kind = "captions";
      track.srclang = "en";
      track.label = "English";
      track.src = button.dataset.captions;
      track.default = true;
      video.append(track);
    }
    stage.append(video);
    stage.classList.add("is-playing");
    video.focus();
    void video.play().catch(() => {
      /* playback refused (e.g. Low Power Mode): the native controls are right there */
    });
  });
}

/* ── Feature tour ────────────────────────────────────────────────── */

const STILL_MS = 6000; // how long a screenshot stays when a clip is missing

export function initTour(): void {
  const tour = document.querySelector<HTMLElement>("[data-tour]");
  if (!tour) return;
  const tabs = [...tour.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panel = tour.querySelector<HTMLElement>('[role="tabpanel"]');
  const playBtn = tour.querySelector<HTMLButtonElement>("[data-tour-play]");
  if (!tabs.length || !panel) return;
  const root: HTMLElement = tour;

  const motion = motionAllowed();
  let index = 0;
  let visible = false;
  let autoAdvance = motion;
  let raf = 0;
  let stillTimer = 0;
  let stillStart = 0;

  const mediaFor = (i: number) => tour.querySelector<HTMLElement>(`.tour-media[data-clip="${tabs[i]?.dataset.clip}"]`);
  const videoFor = (i: number) => mediaFor(i)?.querySelector<HTMLVideoElement>("video") ?? null;
  const progressFor = (i: number) => tabs[i]?.querySelector<HTMLElement>(".tour-progress > span") ?? null;

  const setProgress = (i: number, p: number) => progressFor(i)?.style.setProperty("--p", String(Math.max(0, Math.min(1, p))));

  const stopTicking = () => {
    cancelAnimationFrame(raf);
    window.clearTimeout(stillTimer);
  };

  const tick = () => {
    const video = videoFor(index);
    if (video && video.dataset.attached === "true" && video.duration > 0) {
      setProgress(index, video.currentTime / video.duration);
    } else if (stillStart) {
      setProgress(index, (performance.now() - stillStart) / STILL_MS);
    }
    raf = requestAnimationFrame(tick);
  };

  const next = () => select((index + 1) % tabs.length, false);

  const play = () => {
    stopTicking();
    const video = videoFor(index);
    stillStart = 0;
    if (playBtn) playBtn.hidden = motion || !video || mediaFor(index)?.classList.contains("is-playing") === true;
    if (!visible) return;
    if (video && motion) {
      video.loop = !autoAdvance;
      void playInline(video).then((ok) => {
        if (!ok && autoAdvance) {
          stillStart = performance.now();
          stillTimer = window.setTimeout(next, STILL_MS);
        }
      });
      // Warm up the next clip (metadata and first frames only) so the switch is instant.
      const upcoming = videoFor((index + 1) % tabs.length);
      if (upcoming && autoAdvance) attachSources(upcoming, "metadata");
    } else if (autoAdvance) {
      stillStart = performance.now();
      stillTimer = window.setTimeout(next, STILL_MS);
    }
    raf = requestAnimationFrame(tick);
  };

  function select(i: number, fromUser: boolean): void {
    if (fromUser) autoAdvance = false;
    const previous = videoFor(index);
    if (i !== index && previous) {
      previous.pause();
      previous.currentTime = 0;
      mediaFor(index)?.classList.remove("is-playing");
    }
    setProgress(index, 0);
    index = i;
    tabs.forEach((tab, t) => {
      const on = t === i;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    const clip = tabs[i]?.dataset.clip;
    for (const el of root.querySelectorAll<HTMLElement>(".tour-media, .tour-detail")) el.hidden = el.dataset.clip !== clip;
    panel?.setAttribute("aria-labelledby", tabs[i]?.id ?? "");
    if (!fromUser) {
      // Keep the auto-advancing tab visible in the horizontal (mobile) list without moving the page.
      const list = tabs[i]?.parentElement;
      const tab = tabs[i];
      if (list && tab && list.scrollWidth > list.clientWidth) list.scrollTo({ left: tab.offsetLeft - 20, behavior: motion ? "smooth" : "auto" });
    }
    play();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i, true));
    tab.addEventListener("keydown", (e) => {
      const keys: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
      let target = -1;
      if (e.key in keys) target = (index + (keys[e.key] ?? 0) + tabs.length) % tabs.length;
      else if (e.key === "Home") target = 0;
      else if (e.key === "End") target = tabs.length - 1;
      if (target < 0) return;
      e.preventDefault();
      select(target, true);
      tabs[target]?.focus();
    });
  });

  for (const video of tour.querySelectorAll<HTMLVideoElement>("video")) {
    video.addEventListener("ended", () => {
      if (autoAdvance && videoFor(index) === video) next();
    });
  }

  playBtn?.addEventListener("click", () => {
    const video = videoFor(index);
    if (!video) return;
    video.loop = true;
    // Asked for explicitly: now it is real content with reachable controls.
    video.controls = true;
    video.removeAttribute("aria-hidden");
    video.tabIndex = 0;
    video.setAttribute("aria-label", `${tabs[index]?.querySelector(".tour-tab-title")?.textContent ?? "Feature"} clip`);
    void playInline(video);
    playBtn.hidden = true;
    video.focus();
  });

  // Pause auto-advance while the pointer rests on the stage, so people can watch a clip.
  panel.addEventListener("pointerenter", () => {
    if (!autoAdvance) return;
    const video = videoFor(index);
    if (video) video.loop = true;
    window.clearTimeout(stillTimer);
  });
  panel.addEventListener("pointerleave", () => {
    if (!autoAdvance) return;
    const video = videoFor(index);
    if (video) video.loop = false;
    else if (visible) {
      stillStart = performance.now();
      stillTimer = window.setTimeout(next, STILL_MS);
    }
  });

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visible = entry.isIntersecting;
          if (visible) play();
          else {
            stopTicking();
            videoFor(index)?.pause();
          }
        }
      },
      { threshold: 0.35 },
    );
    io.observe(panel);
  }
}
