/**
 * The films. Each one loads when it comes near, plays while it is well in
 * view and rests on its last picture. Whoever asked their system for less
 * motion or less data gets the still picture and a Play button.
 */

const PHONE = "(max-width: 700px)";

function source(base: string, video: HTMLVideoElement): string {
  const cut = matchMedia(PHONE).matches ? "-phone" : "";
  const av1 = video.canPlayType('video/webm; codecs="av01.0.08M.08"') !== "";
  return `${base}${cut}.${av1 ? "webm" : "mp4"}`;
}

const calm = (): boolean => {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(connection?.saveData);
};

function initFilm(root: HTMLElement): void {
  const base = root.dataset.film;
  const frame = root.querySelector<HTMLElement>(".film-frame");
  const controls = root.querySelector<HTMLElement>(".film-controls");
  const toggle = root.querySelector<HTMLButtonElement>("[data-film-toggle]");
  const label = root.querySelector<HTMLElement>("[data-film-label]");
  if (!base || !frame || !controls || !toggle || !label) return;

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.loop = "loop" in root.dataset;
  video.preload = "none";
  video.disableRemotePlayback = true;
  video.setAttribute("aria-hidden", "true");
  video.tabIndex = -1;
  let loaded = false;
  /** Paused by the visitor: it stays that way. */
  let stopped = calm();
  let inView = false;

  const load = () => {
    if (loaded) return;
    loaded = true;
    video.src = source(base, video);
    video.preload = "auto";
    frame.append(video);
  };
  const play = () => {
    load();
    void video.play().catch(() => {
      stopped = true;
      show();
    });
  };
  const show = () => {
    const playing = !video.paused && !video.ended;
    root.dataset.state = playing ? "playing" : "paused";
    label.textContent = playing ? "Pause" : video.ended ? "Play again" : "Play";
  };

  // The picture stays until there is a frame to replace it.
  video.addEventListener("playing", () => frame.classList.add("is-running"));
  for (const event of ["play", "playing", "pause", "ended"]) video.addEventListener(event, show);
  video.addEventListener("error", () => {
    // Some browsers promise AV1 and cannot keep it.
    if (video.src.endsWith(".webm")) {
      video.src = video.src.replace(/webm$/, "mp4");
      if (inView && !stopped) play();
      return;
    }
    controls.hidden = true;
    video.remove();
  });
  toggle.addEventListener("click", () => {
    if (!video.paused && !video.ended) {
      stopped = true;
      video.pause();
    } else {
      stopped = false;
      play();
    }
  });
  controls.hidden = false;
  show();

  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      if (!stopped) load();
    },
    { rootMargin: "600px 0px" },
  );
  near.observe(frame);
  new IntersectionObserver(
    ([entry]) => {
      inView = Boolean(entry && entry.intersectionRatio >= 0.45);
      if (inView && !stopped && !video.ended) play();
      else if (!inView && !video.paused) video.pause();
    },
    { threshold: [0, 0.45, 0.8] },
  ).observe(frame);

  initChapters(root, video, () => {
    stopped = false;
    play();
  });
  root.querySelector("[data-film-full]")?.addEventListener("click", () => {
    load();
    video.controls = true;
    const request = video.requestFullscreen ?? (video as HTMLVideoElement & { webkitEnterFullscreen?: () => Promise<void> }).webkitEnterFullscreen;
    void Promise.resolve(request?.call(video)).catch(() => undefined);
    stopped = false;
    play();
  });
  document.addEventListener("fullscreenchange", () => {
    if (document.fullscreenElement !== video) video.controls = false;
  });
}

/** The scenes under the film: a line that fills up, and a way to jump. */
function initChapters(root: HTMLElement, video: HTMLVideoElement, play: () => void): void {
  const chapters = [...root.querySelectorAll<HTMLButtonElement>("[data-film-chapter]")].map((button) => ({
    button,
    line: button.querySelector<HTMLElement>(".chapter-line > span"),
    from: Number(button.dataset.filmChapter),
    until: Number(button.dataset.until),
  }));
  if (!chapters.length) return;
  for (const { button, from } of chapters) {
    button.addEventListener("click", () => {
      play();
      const jump = () => (video.currentTime = from + 0.02);
      if (video.readyState >= 1) jump();
      else video.addEventListener("loadedmetadata", jump, { once: true });
    });
  }
  const draw = () => {
    const now = video.currentTime;
    for (const { button, line, from, until } of chapters) {
      const part = Math.min(1, Math.max(0, (now - from) / (until - from)));
      line?.style.setProperty("transform", `scaleX(${part})`);
      if (now >= from && now < until) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
    if (!video.paused) requestAnimationFrame(draw);
  };
  video.addEventListener("play", () => requestAnimationFrame(draw));
  video.addEventListener("seeked", draw);
}

export function initFilms(): void {
  document.querySelectorAll<HTMLElement>("[data-film]").forEach(initFilm);
}
