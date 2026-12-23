/** Browser environment checks shared by the page scripts. */

export const BASE = import.meta.env.BASE_URL;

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
