import "../styles/fonts.css";
import "../styles/tokens.css";
import "../styles/base.css";
import "../styles/guide.css";

import { initCommon, onReady } from "../ui/common.ts";
import { initToc } from "../ui/toc.ts";

onReady(() => {
  initCommon();
  initToc();
});
