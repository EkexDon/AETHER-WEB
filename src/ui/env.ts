/** Browser environment checks shared by the page scripts. */

export const BASE = import.meta.env.BASE_URL;

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Data Saver / "Lite mode": show posters, never start videos on our own. */
export function saveData(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

/** Autoplaying decorative video is allowed. */
export function motionAllowed(): boolean {
  return !prefersReducedMotion() && !saveData();
}

export function isMacLike(): boolean {
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
}

export function safeSessionStorage(): Storage | null {
  try {
    const s = window.sessionStorage;
    const probe = "__aether_probe__";
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function onReady(fn: () => void): void {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn, { once: true });
  else fn();
}
