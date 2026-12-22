import "../styles/fonts.css";
import "../styles/base.css";
import "../styles/home.css";

import { initCommon, onReady } from "../ui/common.ts";
import { initDownloadButtons } from "../ui/download.ts";

onReady(() => {
  initCommon();
  void initDownloadButtons();
});
