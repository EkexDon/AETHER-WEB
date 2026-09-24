/** Sticky nav: hairline once scrolled, disclosure menu on small screens. */

export function initNav(): void {
  const nav = document.querySelector<HTMLElement>("[data-nav]");
  if (!nav) return;

  const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 8);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  const menu = nav.querySelector<HTMLButtonElement>("[data-nav-menu]");
  const links = nav.querySelector<HTMLElement>(".nav-links");
  if (!menu || !links) return;
  const setOpen = (open: boolean) => {
    nav.classList.toggle("is-open", open);
    menu.setAttribute("aria-expanded", String(open));
  };
  menu.addEventListener("click", () => setOpen(!nav.classList.contains("is-open")));
  links.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("is-open")) {
      setOpen(false);
      menu.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (nav.classList.contains("is-open") && !nav.contains(e.target as Node)) setOpen(false);
  });
}
