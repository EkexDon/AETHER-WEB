/** Behaviour every page shares. */

import { isMacLike, onReady } from "./env.ts";
import { renderKeyCaps } from "./keys.ts";
import { initNav } from "./nav.ts";

export function initCommon(): void {
  initNav();
  renderKeyCaps(document, isMacLike());
}

export { onReady };
