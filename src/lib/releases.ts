/**
 * Latest-release lookup and installer selection.
 *
 * The site never hard-codes file names: tauri-action names bundles after the
 * product name, version and target (`AETHER-OS_0.2.0_universal.dmg`,
 * `AETHER-OS_0.2.0_x64-setup.exe`, `AETHER-OS-0.2.0-1.x86_64.rpm` …), so
 * assets are classified by pattern and ranked for the visitor's platform.
 */

import type { Arch, DesktopOS, Platform } from "./platform.ts";
import { LATEST_RELEASE_API, NEWEST_RELEASE_API } from "./site.ts";

export type Format = "dmg" | "exe" | "msi" | "appimage" | "deb" | "rpm";
export type AssetArch = "universal" | Arch;

export interface ReleaseAsset {
  name: string;
  size: number;
  url: string;
  /** `sha256:<hex>` when GitHub computed it. */
  digest?: string;
}

export interface Release {
  tag: string;
  version: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
  assets: ReleaseAsset[];
}

export interface Installer extends ReleaseAsset {
  os: DesktopOS;
  format: Format;
  arch: AssetArch;
}

export interface ClassifiedAssets {
  installers: Installer[];
  checksums: ReleaseAsset | null;
}

export type ReleaseResult =
  | { status: "ok"; release: Release; fromCache?: boolean }
  | { status: "none" }
  | { status: "rate-limited"; resetAt: number | null }
  | { status: "offline" }
  | { status: "error"; message: string };

/* ── Classification ──────────────────────────────────────────────── */

const IGNORED = /\.(sig|tar\.gz|tgz|zip|json|blockmap|asc|sha256)$/i;
const CHECKSUMS = /^sha256sums?(\.txt)?$/i;

export function archFromName(name: string): AssetArch {
  if (/universal/i.test(name)) return "universal";
  if (/(aarch64|arm64)/i.test(name)) return "arm64";
  if (/(x86_64|x86-64|x64|amd64|intel)/i.test(name)) return "x64";
  return "unknown";
}

/** What an asset is, or `null` for signatures, updater archives and the like. */
export function classifyAsset(name: string): { os: DesktopOS; format: Format } | "checksums" | null {
  if (CHECKSUMS.test(name)) return "checksums";
  if (IGNORED.test(name)) return null;
  if (/\.dmg$/i.test(name)) return { os: "macos", format: "dmg" };
  if (/\.exe$/i.test(name)) return { os: "windows", format: "exe" };
  if (/\.msi$/i.test(name)) return { os: "windows", format: "msi" };
  if (/\.appimage$/i.test(name)) return { os: "linux", format: "appimage" };
  if (/\.deb$/i.test(name)) return { os: "linux", format: "deb" };
  if (/\.rpm$/i.test(name)) return { os: "linux", format: "rpm" };
  return null;
}

export function classifyAssets(assets: ReleaseAsset[]): ClassifiedAssets {
  const installers: Installer[] = [];
  let checksums: ReleaseAsset | null = null;
  for (const asset of assets) {
    const kind = classifyAsset(asset.name);
    if (kind === "checksums") checksums = asset;
    else if (kind) installers.push({ ...asset, ...kind, arch: archFromName(asset.name) });
  }
  return { installers, checksums };
}

/* ── Ranking ─────────────────────────────────────────────────────── */

const FORMAT_RANK: Record<Format, number> = { dmg: 0, exe: 0, msi: 1, appimage: 0, deb: 1, rpm: 2 };

/**
 * How well an installer fits a visitor (lower is better), or `null` when it
 * would not run there. Architecture outranks format: a runnable MSI beats an
 * EXE for the wrong CPU.
 */
export function installerScore(installer: Installer, os: DesktopOS, arch: Arch): number | null {
  if (installer.os !== os) return null;
  const a = installer.arch;
  let archRank: number;
  if (os === "macos") {
    if (a === "universal") archRank = 0;
    else if (a === arch) archRank = 1;
    else if (arch === "unknown" && a === "arm64") archRank = 2; // every Mac sold since 2021
    else if (a === "unknown") archRank = 3;
    else if (arch === "unknown" && a === "x64") archRank = 4;
    else if (arch === "arm64" && a === "x64") archRank = 5; // runs under Rosetta 2
    else return null; // Apple Silicon build on an Intel Mac
  } else {
    if (a === arch || a === "universal") archRank = 0;
    else if (arch === "unknown" && a === "x64") archRank = 1;
    else if (a === "unknown") archRank = 2;
    else if (os === "windows" && arch === "arm64" && a === "x64") archRank = 3; // x64 emulation on Windows on Arm
    else return null;
  }
  return archRank * 10 + FORMAT_RANK[installer.format];
}

export function rankInstallers(installers: Installer[], os: DesktopOS, arch: Arch): Installer[] {
  return installers
    .map((i) => ({ i, score: installerScore(i, os, arch) }))
    .filter((x): x is { i: Installer; score: number } => x.score !== null)
    .sort((x, y) => x.score - y.score || x.i.name.localeCompare(y.i.name))
    .map((x) => x.i);
}

export interface InstallerPick {
  primary: Installer | null;
  /** Other runnable installers for the same OS, best first. */
  alternatives: Installer[];
  /**
   * When we could not tell the Mac's CPU and there is no universal build:
   * the other architecture's DMG, to offer right under the button.
   */
  otherMacArch: Installer | null;
}

export function pickInstaller(installers: Installer[], platform: Pick<Platform, "os" | "arch">): InstallerPick {
  const empty: InstallerPick = { primary: null, alternatives: [], otherMacArch: null };
  if (platform.os !== "macos" && platform.os !== "windows" && platform.os !== "linux") return empty;
  const ranked = rankInstallers(installers, platform.os, platform.arch);
  const primary = ranked[0] ?? null;
  if (!primary) return empty;
  let otherMacArch: Installer | null = null;
  if (platform.os === "macos" && platform.arch === "unknown" && primary.arch !== "universal") {
    otherMacArch = installers.find((i) => i.os === "macos" && i.format === "dmg" && i.arch !== primary.arch && i.arch !== "unknown") ?? null;
  }
  const alternatives = installers
    .filter((i) => i.os === platform.os && i !== primary && i !== otherMacArch)
    .sort((x, y) => (installerScore(x, platform.os as DesktopOS, "unknown") ?? 99) - (installerScore(y, platform.os as DesktopOS, "unknown") ?? 99) || x.name.localeCompare(y.name));
  return { primary, alternatives, otherMacArch };
}

/** All installers of one OS in display order (formats, then architectures). */
export function installersFor(installers: Installer[], os: DesktopOS): Installer[] {
  const archOrder: Record<AssetArch, number> = { universal: 0, arm64: 1, x64: 2, unknown: 3 };
  return installers
    .filter((i) => i.os === os)
    .sort((a, b) => FORMAT_RANK[a.format] - FORMAT_RANK[b.format] || archOrder[a.arch] - archOrder[b.arch] || a.name.localeCompare(b.name));
}

/* ── Labels ──────────────────────────────────────────────────────── */

export function formatLabel(format: Format): string {
  switch (format) {
    case "dmg":
      return "Disk image (.dmg)";
    case "exe":
      return "Installer (.exe)";
    case "msi":
      return "MSI package (.msi)";
    case "appimage":
      return "AppImage";
    case "deb":
      return "Debian / Ubuntu (.deb)";
    case "rpm":
      return "Fedora / RHEL / openSUSE (.rpm)";
  }
}

export function archLabel(installer: Pick<Installer, "os" | "arch">): string {
  if (installer.os === "macos") {
    switch (installer.arch) {
      case "universal":
        return "Apple Silicon + Intel";
      case "arm64":
        return "Apple Silicon";
      case "x64":
        return "Intel";
      default:
        return "Mac";
    }
  }
  switch (installer.arch) {
    case "arm64":
      return "ARM64";
    case "x64":
      return "x64";
    default:
      return "";
  }
}

/** Short one-line description, e.g. "Apple Silicon + Intel · .dmg". */
export function installerSummary(installer: Installer): string {
  const ext: Record<Format, string> = { dmg: ".dmg", exe: ".exe", msi: ".msi", appimage: ".AppImage", deb: ".deb", rpm: ".rpm" };
  return [archLabel(installer), ext[installer.format]].filter(Boolean).join(" · ");
}

/* ── Fetching ────────────────────────────────────────────────────── */

export const CACHE_KEY = "aether-web:release:v1";
export const CACHE_TTL_MS = 10 * 60 * 1000;

interface CacheEntry {
  savedAt: number;
  result: ReleaseResult;
}

/** Validate the GitHub API payload; `null` when it is not a release. */
export function parseRelease(json: unknown): Release | null {
  if (!json || typeof json !== "object") return null;
  const r = json as Record<string, unknown>;
  if (typeof r.tag_name !== "string" || !Array.isArray(r.assets)) return null;
  const assets: ReleaseAsset[] = [];
  for (const raw of r.assets as unknown[]) {
    if (!raw || typeof raw !== "object") continue;
    const a = raw as Record<string, unknown>;
    if (typeof a.name !== "string" || typeof a.browser_download_url !== "string") continue;
    if (a.state !== undefined && a.state !== "uploaded") continue;
    assets.push({
      name: a.name,
      size: typeof a.size === "number" ? a.size : 0,
      url: a.browser_download_url,
      ...(typeof a.digest === "string" && /^sha256:[0-9a-f]{64}$/i.test(a.digest) ? { digest: a.digest } : {}),
    });
  }
  return {
    tag: r.tag_name,
    version: r.tag_name.replace(/^v/i, ""),
    name: typeof r.name === "string" && r.name ? r.name : r.tag_name,
    publishedAt: typeof r.published_at === "string" ? r.published_at : "",
    htmlUrl: typeof r.html_url === "string" ? r.html_url : "",
    prerelease: r.prerelease === true,
    assets,
  };
}

/** Status codes every GitHub call shares: 404, rate limits, server errors. */
function httpProblem(res: Response): ReleaseResult | null {
  if (res.status === 404) return { status: "none" };
  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get("x-ratelimit-remaining");
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    if (res.status === 429 || remaining === "0") {
      return { status: "rate-limited", resetAt: Number.isFinite(reset) && reset > 0 ? reset * 1000 : null };
    }
    return { status: "error", message: `GitHub answered ${res.status}` };
  }
  if (!res.ok) return { status: "error", message: `GitHub answered ${res.status}` };
  return null;
}

async function readJson(res: Response): Promise<{ ok: true; json: unknown } | { ok: false }> {
  try {
    return { ok: true, json: await res.json() };
  } catch {
    return { ok: false };
  }
}

/** Interpret `/releases/latest` (exported for tests). */
export async function interpretResponse(res: Response): Promise<ReleaseResult> {
  const problem = httpProblem(res);
  if (problem) return problem;
  const body = await readJson(res);
  if (!body.ok) return { status: "error", message: "GitHub sent an unreadable response" };
  const release = parseRelease(body.json);
  return release ? { status: "ok", release } : { status: "error", message: "GitHub sent an unexpected response" };
}

/**
 * Interpret `/releases?per_page=1`. An empty list means nothing is published
 * yet — answered with 200, so a first visit before the first release logs no
 * failed request. When the newest release is a pre-release, the caller asks
 * `/releases/latest` for the newest stable one.
 */
export async function interpretListResponse(res: Response): Promise<ReleaseResult | "ask-latest"> {
  const problem = httpProblem(res);
  if (problem) return problem;
  const body = await readJson(res);
  if (!body.ok || !Array.isArray(body.json)) return { status: "error", message: "GitHub sent an unexpected response" };
  const newest = body.json[0] as Record<string, unknown> | undefined;
  if (!newest) return { status: "none" };
  if (newest.draft === true || newest.prerelease === true) return "ask-latest";
  const release = parseRelease(newest);
  return release ? { status: "ok", release } : { status: "error", message: "GitHub sent an unexpected response" };
}

export interface FetchReleaseOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  now?: () => number;
  /** `navigator.onLine`; `false` short-circuits to "offline". */
  online?: boolean;
}

export function readCache(storage: FetchReleaseOptions["storage"], now: number): ReleaseResult | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    if (!entry || typeof entry.savedAt !== "number" || !entry.result) return null;
    const age = now - entry.savedAt;
    if (age < 0 || age > CACHE_TTL_MS) return null;
    if (entry.result.status === "rate-limited" && entry.result.resetAt && now >= entry.result.resetAt) return null;
    if (entry.result.status === "ok") return { ...entry.result, fromCache: true };
    return entry.result;
  } catch {
    return null;
  }
}

function writeCache(storage: FetchReleaseOptions["storage"], now: number, result: ReleaseResult): void {
  if (!storage) return;
  if (result.status !== "ok" && result.status !== "none" && result.status !== "rate-limited") return;
  try {
    const stored: ReleaseResult = result.status === "ok" ? { status: "ok", release: result.release } : result;
    storage.setItem(CACHE_KEY, JSON.stringify({ savedAt: now, result: stored } satisfies CacheEntry));
  } catch {
    /* storage full or blocked: caching is optional */
  }
}

/**
 * Ask GitHub for the latest published, stable release (what
 * `/releases/latest` returns, and what the app's update check reads).
 * Never throws.
 */
export async function fetchLatestRelease(options: FetchReleaseOptions = {}): Promise<ReleaseResult> {
  const now = (options.now ?? Date.now)();
  const cached = readCache(options.storage ?? null, now);
  if (cached) return cached;
  if (options.online === false) return { status: "offline" };

  const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  if (!fetchImpl) return { status: "error", message: "This browser cannot fetch" };

  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timeoutMs = options.timeoutMs ?? 8000;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller?.abort();
  }, timeoutMs);

  let result: ReleaseResult;
  try {
    const init: RequestInit = { headers: { Accept: "application/vnd.github+json" }, signal: controller?.signal ?? null };
    const listed = await interpretListResponse(await fetchImpl(NEWEST_RELEASE_API, init));
    result = listed === "ask-latest" ? await interpretResponse(await fetchImpl(LATEST_RELEASE_API, init)) : listed;
  } catch {
    result = timedOut
      ? { status: "error", message: "GitHub did not answer in time" }
      : { status: "error", message: "Could not reach GitHub" };
  } finally {
    clearTimeout(timer);
  }
  writeCache(options.storage ?? null, now, result);
  return result;
}
