import "../styles/fonts.css";
import "../styles/base.css";
import "../styles/home.css";

import { initCommon, onReady } from "../ui/common.ts";
import { initDownloadButtons } from "../ui/download.ts";
import { initFilms } from "../ui/film.ts";
import { initPlaces, initTaskLine, initVersions } from "../ui/try.ts";

onReady(() => {
  initCommon();
  void initDownloadButtons();
  initFilms();
  initTaskLine();
  initVersions();
  initPlaces();
});
