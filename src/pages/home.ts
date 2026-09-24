import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/base.css";
import "../styles/home.css";

import { initCommon, onReady } from "../ui/common.ts";
import { initDownloadButtons } from "../ui/download.ts";
import { initHeroLoop, initTour, initTrailer } from "../ui/media.ts";
import { initReveal } from "../ui/reveal.ts";

onReady(() => {
  initCommon();
  void initDownloadButtons();
  initHeroLoop();
  initTrailer();
  initTour();
  initReveal([
    ".section-head",
    ".trailer-head",
    ".trailer-stage",
    ".ws-group",
    ".local-copy",
    ".netlog",
    ".keyboard-copy",
    ".keyboard-panel",
    ".ai-visual",
    ".ai-copy",
    ".extend-card",
    ".numbers-head",
    ".stat",
    ".cta-copy",
    ".cta-action",
  ]);
});
