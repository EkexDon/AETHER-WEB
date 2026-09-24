/** Behaviour every page shares. */

import { isMacLike, onReady } from "./env.ts";
import { initShortcuts } from "./keyboard.ts";
import { renderKeyCaps } from "./keys.ts";
import { initNav } from "./nav.ts";
import { initPalette, type PaletteHandle } from "./palette.ts";
import { initTheme } from "./theme.ts";

export function initCommon(): PaletteHandle | null {
  const mac = isMacLike();
  initTheme();
  initNav();
  renderKeyCaps(document, mac);
  const palette = initPalette();
  initShortcuts(mac, palette);
  return palette;
}

export { onReady };
