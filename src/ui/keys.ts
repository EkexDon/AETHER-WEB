/** Re-render key caps for the visitor's keyboard (⌘ on Macs, Ctrl elsewhere). */

import { shortcutKeys } from "../lib/shortcuts.ts";

export function renderKeyCaps(root: ParentNode, mac: boolean): void {
  if (mac) return; // the HTML ships macOS glyphs
  for (const el of root.querySelectorAll<HTMLElement>("kbd.keys[data-shortcut]")) {
    const keys = shortcutKeys(el.dataset.shortcut ?? "", false);
    const range = el.dataset.range;
    if (range && keys.length) keys[keys.length - 1] = range;
    el.replaceChildren(
      ...keys.map((k) => {
        const cap = document.createElement("kbd");
        cap.textContent = k;
        return cap;
      }),
    );
  }
}
