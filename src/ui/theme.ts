/** Light / dark theme: follows the system until the visitor picks one. */

const KEY = "aether-web-theme";
type Theme = "light" | "dark";

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function currentTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function apply(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === "light" ? "#f8f7f4" : "#131312";
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]")) {
    btn.setAttribute("aria-label", theme === "light" ? "Switch to the dark theme" : "Switch to the light theme");
  }
}

export function toggleTheme(): void {
  const next: Theme = currentTheme() === "light" ? "dark" : "light";
  try {
    // Choosing the system's own theme means "follow the system" again.
    if (next === systemTheme()) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    /* private mode: the choice lasts for this page view */
  }
  apply(next);
}

export function initTheme(): void {
  apply(stored() ?? systemTheme());
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    if (!stored()) apply(systemTheme());
  });
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]")) {
    btn.addEventListener("click", toggleTheme);
  }
}
