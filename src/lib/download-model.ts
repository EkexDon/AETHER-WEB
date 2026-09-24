/**
 * What the download buttons say and where they point, derived from the
 * release lookup and the visitor's platform. Pure, so every state — ready,
 * not released yet, rate-limited, offline, phone — is covered by tests and
 * none of them ends in a dead button.
 */

import { formatBytes, formatDate, formatRelativeMinutes } from "./format.ts";
import { isDesktop, OS_LABEL, type Platform } from "./platform.ts";
import { classifyAssets, installerSummary, pickInstaller, type Installer, type ReleaseResult } from "./releases.ts";
import { RELEASES_URL } from "./site.ts";

export type CtaStatus = "ready" | "preparing" | "no-build" | "mobile" | "unreachable" | "loading";

export interface CtaModel {
  status: CtaStatus;
  label: string;
  href: string;
  /** True when `href` downloads a file directly. */
  direct: boolean;
  /** One quiet line under the button. */
  meta: string;
  /** Link offered right under the button (e.g. the other Mac architecture). */
  alt: { label: string; href: string } | null;
  installer: Installer | null;
  version: string | null;
}

export interface ModelInput {
  result: ReleaseResult | null;
  platform: Platform;
  /** URL of the site's download page (with base). */
  downloadPage: string;
  now?: number;
}

function osName(platform: Platform): string {
  return OS_LABEL[platform.os];
}

export function buildCtaModel({ result, platform, downloadPage, now = Date.now() }: ModelInput): CtaModel {
  const target = isDesktop(platform.os) ? osName(platform) : null;
  const base: Omit<CtaModel, "status" | "label" | "href" | "meta"> = { direct: false, alt: null, installer: null, version: null };

  if (platform.mobile || platform.os === "ios" || platform.os === "android") {
    // Phones get no file. The button copies the download page's link (the UI
    // adds "Email it to yourself" and the system share sheet next to it).
    const released = result?.status === "ok" ? `v${result.release.version} is` : "AETHER-OS is";
    return {
      ...base,
      status: "mobile",
      label: "Copy the download link",
      href: downloadPage,
      meta: `${released} available for desktop — macOS, Windows and Linux. Send yourself the link and install it on your computer.`,
      version: result?.status === "ok" ? result.release.version : null,
    };
  }

  if (!result) {
    return {
      ...base,
      status: "loading",
      label: target ? `Download for ${target}` : "Download AETHER-OS",
      href: downloadPage,
      meta: "Checking the latest release…",
    };
  }

  switch (result.status) {
    case "none":
      return {
        ...base,
        status: "preparing",
        label: target ? `Get AETHER-OS for ${target}` : "Get AETHER-OS",
        href: `${downloadPage}#status`,
        meta: "First public build is being prepared — build from source today.",
      };
    case "rate-limited":
    case "offline":
    case "error": {
      const why =
        result.status === "rate-limited"
          ? `GitHub's rate limit was reached${result.resetAt ? `; this page can check again ${formatRelativeMinutes(result.resetAt, now)}` : ""}.`
          : result.status === "offline"
            ? "You seem to be offline."
            : "GitHub could not be reached just now.";
      return {
        ...base,
        status: "unreachable",
        label: target ? `Download for ${target}` : "Download AETHER-OS",
        href: `${RELEASES_URL}/latest`,
        meta: `Opens the latest release on GitHub. ${why}`,
      };
    }
    case "ok": {
      const release = result.release;
      const { installers } = classifyAssets(release.assets);
      const pick = pickInstaller(installers, platform);
      const version = release.version;
      if (!pick.primary) {
        return {
          ...base,
          version,
          status: "no-build",
          label: "See all downloads",
          href: downloadPage,
          meta: target
            ? `v${version} has no ${target} build for this computer — see every platform, or build from source.`
            : `v${version} is available for macOS, Windows and Linux.`,
        };
      }
      const primary = pick.primary;
      const date = formatDate(release.publishedAt);
      const metaParts = [`v${version}`, installerSummary(primary), formatBytes(primary.size)].filter(Boolean);
      let alt: CtaModel["alt"] = null;
      if (pick.otherMacArch) {
        const size = formatBytes(pick.otherMacArch.size);
        alt = {
          label: pick.otherMacArch.arch === "x64" ? `Intel Mac? Get the Intel build${size ? ` (${size})` : ""}` : `Apple Silicon Mac? Get that build${size ? ` (${size})` : ""}`,
          href: pick.otherMacArch.url,
        };
      }
      return {
        status: "ready",
        label: `Download for ${target ?? "your computer"}`,
        href: primary.url,
        direct: true,
        meta: metaParts.join(" · ") + (date ? ` — ${date}` : ""),
        alt,
        installer: primary,
        version,
      };
    }
  }
}

/** The one-paragraph first-launch hint shown after a direct download starts. */
export function firstLaunchHint(installer: Installer): { title: string; body: string; anchor: string } {
  switch (installer.os) {
    case "macos":
      return {
        title: "Opening it the first time",
        body: "Drag AETHER-OS into Applications. The build is not notarized yet, so macOS blocks the first launch: open System Settings → Privacy & Security and click Open Anyway (on macOS 14 and earlier, Control-click the app and choose Open).",
        anchor: "macos",
      };
    case "windows":
      return {
        title: "Running the installer",
        body: "The installer is not signed with a paid code-signing certificate yet, so SmartScreen may say “Windows protected your PC”. Click More info, then Run anyway. WebView2 is installed automatically if it is missing.",
        anchor: "windows",
      };
    case "linux":
      return {
        title: "Starting it",
        body:
          installer.format === "appimage"
            ? "Make the AppImage executable, then run it: chmod +x AETHER-OS_*.AppImage && ./AETHER-OS_*.AppImage"
            : installer.format === "deb"
              ? "Install it with apt so dependencies come along: sudo apt install ./AETHER-OS_*.deb"
              : "Install it with dnf so dependencies come along: sudo dnf install ./AETHER-OS-*.rpm",
        anchor: "linux",
      };
  }
}
