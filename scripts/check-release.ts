/**
 * Prints what the download buttons would offer right now, from the live
 * GitHub API (or the dev fixture with --fixture), for every platform.
 *
 *   npm run check-release
 *   npm run check-release -- --fixture
 *
 * Exits 1 when a published release has no installer for one of the three
 * desktop systems, so it can double as a post-release smoke test.
 */

import { buildCtaModel } from "../src/lib/download-model.ts";
import { FIXTURE_RELEASE_JSON } from "../src/lib/fixture.ts";
import { formatBytes } from "../src/lib/format.ts";
import type { Platform } from "../src/lib/platform.ts";
import { classifyAssets, fetchLatestRelease, installersFor, parseRelease, type ReleaseResult } from "../src/lib/releases.ts";

const useFixture = process.argv.includes("--fixture");

async function lookUp(): Promise<ReleaseResult> {
  if (!useFixture) return fetchLatestRelease({ timeoutMs: 10_000 });
  const release = parseRelease(FIXTURE_RELEASE_JSON);
  return release ? { status: "ok", release } : { status: "error", message: "fixture does not parse" };
}

const platforms: [string, Platform][] = [
  ["macOS (CPU unknown, e.g. Safari)", { os: "macos", arch: "unknown", mobile: false }],
  ["macOS Apple Silicon", { os: "macos", arch: "arm64", mobile: false }],
  ["macOS Intel", { os: "macos", arch: "x64", mobile: false }],
  ["Windows x64", { os: "windows", arch: "x64", mobile: false }],
  ["Windows on Arm", { os: "windows", arch: "arm64", mobile: false }],
  ["Linux x64", { os: "linux", arch: "x64", mobile: false }],
  ["Linux arm64", { os: "linux", arch: "arm64", mobile: false }],
  ["iPhone", { os: "ios", arch: "arm64", mobile: true }],
];

const result = await lookUp();
console.log(`Source: ${useFixture ? "dev fixture" : "api.github.com"}`);
console.log(`Status: ${result.status}${result.status === "error" ? ` (${result.message})` : ""}`);

if (result.status === "ok") {
  const { release } = result;
  console.log(`Release: ${release.name} (${release.tag}) published ${release.publishedAt}\n`);
  const { installers, checksums } = classifyAssets(release.assets);
  for (const os of ["macos", "windows", "linux"] as const) {
    for (const i of installersFor(installers, os)) {
      console.log(`  ${os.padEnd(8)} ${i.format.padEnd(9)} ${i.arch.padEnd(10)} ${formatBytes(i.size).padStart(8)}  ${i.name}`);
    }
  }
  console.log(`  checksums ${checksums ? checksums.name : "— none attached"}\n`);
}

let missing = false;
for (const [label, platform] of platforms) {
  const m = buildCtaModel({ result, platform, downloadPage: "/download/" });
  console.log(`${label.padEnd(34)} → ${m.label} [${m.status}]`);
  console.log(`${"".padEnd(34)}   ${m.href}${m.alt ? `\n${"".padEnd(34)}   alt: ${m.alt.label}` : ""}`);
  if (result.status === "ok" && !platform.mobile && platform.arch !== "arm64" && m.status !== "ready") missing = true;
}

if (missing) {
  console.error("\nA published release is missing an installer for a common desktop platform.");
  process.exit(1);
}
