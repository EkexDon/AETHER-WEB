/** Fade sections up as they scroll in. Content is fully visible without JS or with reduced motion. */

import { prefersReducedMotion } from "./env.ts";

export function initReveal(selectors: string[]): void {
  if (prefersReducedMotion() || !("IntersectionObserver" in window)) return;
  const targets: HTMLElement[] = [];
  for (const sel of selectors) {
    document.querySelectorAll<HTMLElement>(sel).forEach((el, i) => {
      // Anything already on screen stays put: no flash, no layout shift.
      if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
      el.classList.add("reveal");
      el.style.setProperty("--i", String(Number(el.dataset.revealIndex ?? i % 4)));
      targets.push(el);
    });
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );
  targets.forEach((t) => io.observe(t));
}
