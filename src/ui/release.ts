/**
 * One shared lookup per page: the visitor's platform and the latest release.
 * In `npm run dev` only, `?release=fixture|fixture-split|none|ratelimit|offline|error`
 * and `?os=…&arch=…` preview the other states.
 */

import { detectPlatform, platformOverride, readWebglRenderer, type Platform } from "../lib/platform.ts";
import { fetchLatestRelease, parseRelease, type ReleaseResult } from "../lib/releases.ts";
import { safeSessionStorage } from "./env.ts";

export interface ReleaseContext {
  platform: Platform;
  result: ReleaseResult;
}

let pending: Promise<ReleaseContext> | null = null;

async function lookUpRelease(): Promise<ReleaseResult> {
  if (import.meta.env.DEV) {
    // Dynamic import: the fixture never reaches a production bundle.
    const { fixtureRelease, fixtureResult } = await import("../lib/fixture.ts");
    const flag = new URLSearchParams(location.search).get("release");
    const release = parseRelease(fixtureRelease(flag));
    if (release) return { status: "ok", release };
    const preset = fixtureResult(flag);
    if (preset) {
      await new Promise((r) => setTimeout(r, 400)); // let the loading state show
      return preset;
    }
  }
  return fetchLatestRelease({ storage: safeSessionStorage(), online: navigator.onLine });
}

async function lookUpPlatform(): Promise<Platform> {
  const detected = await detectPlatform(navigator as Parameters<typeof detectPlatform>[0], { renderer: () => readWebglRenderer() });
  if (import.meta.env.DEV) {
    const override = platformOverride(location.search);
    if (override) return { ...detected, ...override };
  }
  return detected;
}

export function loadReleaseContext(): Promise<ReleaseContext> {
  pending ??= Promise.all([lookUpPlatform(), lookUpRelease()]).then(([platform, result]) => ({ platform, result }));
  return pending;
}

/** Platform only (no network), for things like highlighting the visitor's install guide. */
export function loadPlatform(): Promise<Platform> {
  return lookUpPlatform();
}
