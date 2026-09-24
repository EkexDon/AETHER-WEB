/**
 * Preview data for the download UI while no release is published.
 * Only reachable in `npm run dev` via `?release=fixture` (and the other
 * `?release=` states); production builds ignore the flag.
 *
 * `FIXTURE_RELEASE_JSON` is what the release workflow in the app repository
 * (.github/workflows/release.yml) attaches: one universal DMG plus the
 * `.app.tar.gz` tauri-action uploads next to it, the Windows EXE and MSI,
 * the Linux AppImage, deb and rpm, and SHA256SUMS.txt. File names follow
 * tauri-action's naming for productName "AETHER-OS"; sizes and digests are
 * placeholders, not measurements. `FIXTURE_SPLIT_RELEASE_JSON`
 * (`?release=fixture-split`) swaps the universal DMG for per-architecture
 * ones, to exercise the Intel / Apple Silicon logic.
 */

import type { ReleaseResult } from "./releases.ts";
import { REPO_URL } from "./site.ts";

const DL = `${REPO_URL}/releases/download/v0.2.0`;
const MB = 1_000_000;
const digest = (seed: string) => `sha256:${seed.repeat(64).slice(0, 64)}`;

type Row = [name: string, size: number, seed: string];

function releaseJson(rows: Row[]) {
  return {
    tag_name: "v0.2.0",
    name: "AETHER-OS v0.2.0",
    html_url: `${REPO_URL}/releases/tag/v0.2.0`,
    published_at: "2026-09-23T18:00:00Z",
    prerelease: false,
    draft: false,
    assets: rows.map(([name, size, seed]) => ({
      name,
      size: Math.round(size),
      state: "uploaded",
      browser_download_url: `${DL}/${name}`,
      digest: digest(seed),
    })),
  };
}

const COMMON: Row[] = [
  ["AETHER-OS_0.2.0_x64-setup.exe", 9.8 * MB, "e"],
  ["AETHER-OS_0.2.0_x64_en-US.msi", 12.1 * MB, "f"],
  ["AETHER-OS_0.2.0_amd64.AppImage", 88.6 * MB, "1"],
  ["AETHER-OS_0.2.0_amd64.deb", 14.3 * MB, "2"],
  ["AETHER-OS-0.2.0-1.x86_64.rpm", 14.4 * MB, "3"],
  ["SHA256SUMS.txt", 812, "4"],
];

/** The asset list the release workflow produces. */
export const FIXTURE_RELEASE_JSON = releaseJson([
  ["AETHER-OS_0.2.0_universal.dmg", 31.4 * MB, "a"],
  ["AETHER-OS_universal.app.tar.gz", 30.8 * MB, "d"],
  ...COMMON,
]);

/** Per-architecture DMGs instead of a universal one. */
export const FIXTURE_SPLIT_RELEASE_JSON = releaseJson([
  ["AETHER-OS_0.2.0_aarch64.dmg", 16.2 * MB, "b"],
  ["AETHER-OS_0.2.0_x64.dmg", 16.9 * MB, "c"],
  ["AETHER-OS_aarch64.app.tar.gz", 15.9 * MB, "d"],
  ...COMMON,
]);

/** Release payload for `?release=fixture` / `?release=fixture-split`. */
export function fixtureRelease(flag: string | null): unknown {
  if (flag === "fixture") return FIXTURE_RELEASE_JSON;
  if (flag === "fixture-split") return FIXTURE_SPLIT_RELEASE_JSON;
  return null;
}

/** Dev-only states for `?release=` that need no release payload. */
export function fixtureResult(flag: string | null): ReleaseResult | null {
  switch (flag) {
    case "none":
      return { status: "none" };
    case "ratelimit":
      return { status: "rate-limited", resetAt: Date.now() + 20 * 60 * 1000 };
    case "offline":
      return { status: "offline" };
    case "error":
      return { status: "error", message: "GitHub answered 502" };
    default:
      return null;
  }
}
