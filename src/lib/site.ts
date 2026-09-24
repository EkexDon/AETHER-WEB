/**
 * Facts about the product that more than one page uses. Everything here is
 * checked against the AETHER-OS repository (v0.2.0); update it together
 * with the app, never by guesswork.
 */

export const REPO_OWNER = "EkexDon";
export const REPO_NAME = "AETHER-OS";
export const REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const RELEASES_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases`;
/** Newest release first; `[]` (not a 404) while nothing is published. */
export const NEWEST_RELEASE_API = `${RELEASES_API}?per_page=1`;
/** Newest published, non-prerelease release; 404 while there is none. */
export const LATEST_RELEASE_API = `${RELEASES_API}/latest`;

/**
 * Git ref the documentation links point at (releases are cut from `main`).
 * Override at build time with `DOCS_REF=v0.2.0 npm run build` — e.g. to pin
 * the docs to a release tag. Vite injects the value as `__DOCS_REF__`.
 */
declare const __DOCS_REF__: string | undefined;
const buildRef = typeof __DOCS_REF__ === "string" && __DOCS_REF__ ? __DOCS_REF__ : undefined;
const envRef = typeof process !== "undefined" ? process.env?.DOCS_REF || undefined : undefined;
export const DOCS_REF = buildRef ?? envRef ?? "main";
/** `https://github.com/EkexDon/AETHER-OS/blob/<ref>/<path>` */
export const docsUrl = (path: string): string => `${REPO_URL}/blob/${DOCS_REF}/${path}`;

/** Version described by the copy on this site (the latest release may be newer). */
export const APP_VERSION = "0.2.0";

/** Honest numbers, counted in the app repository at v0.2.0. */
export const STATS = {
  workspaces: 19,
  backendCommands: 237,
  rustTests: 693,
  frontendTests: 1435,
  frontendTestFiles: 153,
} as const;

/** `minimumSystemVersion` in src-tauri/tauri.conf.json. */
export const MACOS_MINIMUM = "12";
