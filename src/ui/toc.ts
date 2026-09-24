/** Highlight the table-of-contents entry for the section being read. */

export function initToc(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".guide-toc a[href^='#']")];
  if (!links.length || !("IntersectionObserver" in window)) return;
  const byId = new Map(links.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
  const targets = [...byId.keys()].map((id) => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el));
  const visible = new Set<string>();

  const update = () => {
    // The first visible section in document order wins.
    const current = targets.find((t) => visible.has(t.id));
    if (!current) return;
    for (const a of links) a.classList.toggle("is-current", a === byId.get(current.id));
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target.id);
        else visible.delete(entry.target.id);
      }
      update();
    },
    { rootMargin: "-80px 0px -55% 0px" },
  );
  targets.forEach((t) => io.observe(t));
}
