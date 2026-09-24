/**
 * Site-wide shortcuts, mirroring the app: ⌘K / Ctrl+K opens the site
 * launcher, ⇧⌘L / Ctrl+Shift+L switches the theme. On the landing page,
 * pressing any shortcut from the keyboard section lights up its row.
 */

import { canonicalShortcut, eventToShortcut } from "../lib/shortcuts.ts";
import type { PaletteHandle } from "./palette.ts";
import { toggleTheme } from "./theme.ts";

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

export function initShortcuts(mac: boolean, palette: PaletteHandle | null): void {
  const rows = [...document.querySelectorAll<HTMLElement>("[data-shortcut-list] [data-keys]")];
  const timers = new WeakMap<HTMLElement, number>();

  const flash = (row: HTMLElement) => {
    row.classList.add("is-hit");
    window.clearTimeout(timers.get(row));
    timers.set(
      row,
      window.setTimeout(() => row.classList.remove("is-hit"), 1400),
    );
  };

  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.repeat) return;
    const combo = eventToShortcut(e, mac);
    if (!combo) return;
    const dialogOpen = Boolean(document.querySelector("dialog[open]"));

    if (combo === "mod+k" && palette && !dialogOpen) {
      e.preventDefault();
      palette.open();
    } else if (combo === "mod+shift+l" && !isTyping(e.target)) {
      e.preventDefault();
      toggleTheme();
    }

    if (!rows.length || dialogOpen) return;
    const wanted = /^mod\+[1-9]$/.test(combo) ? "mod+1" : combo;
    for (const row of rows) {
      if (canonicalShortcut(row.dataset.keys ?? "") === wanted) flash(row);
    }
  });
}
