import { describe, expect, it } from "vitest";
import { buildCtaModel, firstLaunchHint } from "./download-model.ts";
import { FIXTURE_RELEASE_JSON, FIXTURE_SPLIT_RELEASE_JSON } from "./fixture.ts";
import type { Platform } from "./platform.ts";
import { classifyAssets, parseRelease, type ReleaseResult } from "./releases.ts";

const PAGE = "/download/";
const release = parseRelease(FIXTURE_RELEASE_JSON);
if (!release) throw new Error("fixture must parse");
const ok: ReleaseResult = { status: "ok", release };
const mac: Platform = { os: "macos", arch: "unknown", mobile: false };
const win: Platform = { os: "windows", arch: "x64", mobile: false };
const linux: Platform = { os: "linux", arch: "x64", mobile: false };

const model = (result: ReleaseResult | null, platform: Platform) => buildCtaModel({ result, platform, downloadPage: PAGE, now: 0 });

describe("buildCtaModel", () => {
  it("links straight to the right installer when a release exists", () => {
    const m = model(ok, mac);
    expect(m).toMatchObject({ status: "ready", direct: true, label: "Download for macOS", version: "0.2.0" });
    expect(m.href).toMatch(/AETHER-OS_0\.2\.0_universal\.dmg$/);
    expect(m.meta).toBe("v0.2.0 · Apple Silicon + Intel · .dmg · 31.4 MB — September 23, 2026");
    expect(model(ok, win).href).toMatch(/_x64-setup\.exe$/);
    expect(model(ok, linux).href).toMatch(/\.AppImage$/);
  });

  it("offers the other Mac build when the CPU is unknown and there is no universal DMG", () => {
    const split = parseRelease(FIXTURE_SPLIT_RELEASE_JSON);
    if (!split) throw new Error("fixture must parse");
    const m = model({ status: "ok", release: split }, mac);
    expect(m.href).toMatch(/_aarch64\.dmg$/);
    expect(m.alt?.label).toMatch(/^Intel Mac\? Get the Intel build \(16\.9 MB\)$/);
    expect(model({ status: "ok", release: split }, { ...mac, arch: "x64" }).alt).toBeNull();
    // Never an Apple Silicon build for an Intel Mac.
    expect(model({ status: "ok", release: split }, { ...mac, arch: "x64" }).href).toMatch(/_x64\.dmg$/);
    expect(model({ status: "ok", release: split }, { ...mac, arch: "arm64" }).href).toMatch(/_aarch64\.dmg$/);
  });

  it("is honest before the first release and still leads somewhere useful", () => {
    const m = model({ status: "none" }, mac);
    expect(m).toMatchObject({ status: "preparing", direct: false, label: "Get AETHER-OS for macOS", href: "/download/#status" });
    expect(m.meta).toMatch(/being prepared/);
  });

  it("falls back to GitHub when the API cannot answer", () => {
    for (const result of [{ status: "offline" }, { status: "error", message: "x" }, { status: "rate-limited", resetAt: 5 * 60_000 }] as ReleaseResult[]) {
      const m = model(result, win);
      expect(m.status).toBe("unreachable");
      expect(m.href).toBe("https://github.com/EkexDon/AETHER-OS/releases/latest");
      expect(m.label).toBe("Download for Windows");
    }
    expect(model({ status: "rate-limited", resetAt: 5 * 60_000 }, win).meta).toMatch(/in 5 minutes/);
  });

  it("offers phones the link to send to a computer instead of a file", () => {
    const m = model(ok, { os: "ios", arch: "arm64", mobile: true });
    expect(m).toMatchObject({ status: "mobile", direct: false, href: PAGE, label: "Copy the download link", installer: null });
    expect(m.meta).toBe("v0.2.0 is available for desktop — macOS, Windows and Linux. Send yourself the link and install it on your computer.");
    for (const result of [null, { status: "none" }, { status: "offline" }] as (ReleaseResult | null)[]) {
      const android = model(result, { os: "android", arch: "unknown", mobile: true });
      expect(android).toMatchObject({ status: "mobile", direct: false, href: PAGE });
      expect(android.meta).toMatch(/^AETHER-OS is available for desktop/);
    }
  });

  it("explains a missing build for this computer", () => {
    const m = model(ok, { os: "linux", arch: "arm64", mobile: false });
    expect(m).toMatchObject({ status: "no-build", label: "See all downloads", href: PAGE });
    expect(model(ok, { os: "chromeos", arch: "x64", mobile: false }).status).toBe("no-build");
  });

  it("shows a neutral state while loading", () => {
    expect(model(null, linux)).toMatchObject({ status: "loading", label: "Download for Linux", href: PAGE });
  });
});

describe("firstLaunchHint", () => {
  const { installers } = classifyAssets(release.assets);
  const byFormat = (f: string) => installers.find((i) => i.format === f);

  it("covers every installer type", () => {
    const dmg = byFormat("dmg");
    const exe = byFormat("exe");
    const appimage = byFormat("appimage");
    const deb = byFormat("deb");
    const rpm = byFormat("rpm");
    if (!dmg || !exe || !appimage || !deb || !rpm) throw new Error("fixture incomplete");
    expect(firstLaunchHint(dmg)).toMatchObject({ anchor: "macos" });
    expect(firstLaunchHint(dmg).body).toMatch(/Open Anyway/);
    expect(firstLaunchHint(exe).body).toMatch(/Run anyway/);
    expect(firstLaunchHint(appimage).body).toMatch(/chmod \+x/);
    expect(firstLaunchHint(deb).body).toMatch(/apt install/);
    expect(firstLaunchHint(rpm).body).toMatch(/dnf install/);
  });
});
