/** The bar at the top: a line once scrolled, dark over the evening, a menu on small screens. */

export function initNav(): void {
  const nav = document.querySelector<HTMLElement>("[data-nav]");
  if (!nav) return;
  const night = document.querySelector<HTMLElement>("[data-night]");

  const onScroll = () => {
    nav.classList.toggle("is-scrolled", window.scrollY > 8);
    if (!night) return;
    const { top, bottom } = night.getBoundingClientRect();
    const middle = nav.offsetHeight / 2;
    nav.classList.toggle("night", top <= middle && bottom > middle);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });

  const menu = nav.querySelector<HTMLButtonElement>("[data-nav-menu]");
  const links = nav.querySelector<HTMLElement>(".nav-links");
  if (!menu || !links) return;
  const setOpen = (open: boolean) => {
    nav.classList.toggle("is-open", open);
    menu.setAttribute("aria-expanded", String(open));
    menu.textContent = open ? "Close" : "Menu";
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
