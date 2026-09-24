/**
 * Visitor platform detection for the download button.
 *
 * Order of evidence: `navigator.userAgentData` (Chromium, with the
 * high-entropy `architecture` hint), then the classic user-agent string,
 * then — only for Macs whose architecture is still unknown — the WebGL
 * renderer name. Every function that decides something takes plain values so
 * it can be tested without a browser.
 */

export type OS = "macos" | "windows" | "linux" | "ios" | "android" | "chromeos" | "unknown";
export type Arch = "arm64" | "x64" | "unknown";

export interface Platform {
  os: OS;
  arch: Arch;
  /** Phones and tablets: AETHER-OS is a desktop app. */
  mobile: boolean;
}

/** Desktop systems AETHER-OS ships builds for. */
export type DesktopOS = "macos" | "windows" | "linux";

export const OS_LABEL: Record<OS, string> = {
  macos: "macOS",
  windows: "Windows",
  linux: "Linux",
  ios: "iOS",
  android: "Android",
  chromeos: "ChromeOS",
  unknown: "your computer",
};

export function isDesktop(os: OS): os is DesktopOS {
  return os === "macos" || os === "windows" || os === "linux";
}

/** Minimal shape of the parts of `navigator` we read (easy to fake in tests). */
export interface NavigatorLike {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  userAgentData?: {
    platform?: string;
    mobile?: boolean;
    getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
  };
}

/** Architecture from a user-agent string, when the string says so at all. */
export function archFromUserAgent(ua: string): Arch {
  if (/\b(aarch64|arm64|armv8)\b/i.test(ua)) return "arm64";
  if (/\b(x86_64|x86-64|win64|wow64|x64|amd64)\b/i.test(ua)) return "x64";
  return "unknown";
}

/**
 * Parse the classic user-agent string. Macs always claim "Intel Mac OS X",
 * so their architecture stays unknown here; iPadOS 13+ pretends to be a Mac
 * and is recognised by its touch points.
 */
export function detectFromUserAgent(ua: string, platform = "", maxTouchPoints = 0): Platform {
  const s = ua || "";
  if (/android/i.test(s)) return { os: "android", arch: "unknown", mobile: true };
  if (/iphone|ipad|ipod/i.test(s)) return { os: "ios", arch: "arm64", mobile: true };
  if (/macintosh|mac os x/i.test(s) || /^mac/i.test(platform)) {
    if (maxTouchPoints > 1) return { os: "ios", arch: "arm64", mobile: true };
    return { os: "macos", arch: "unknown", mobile: false };
  }
  if (/cros/i.test(s)) return { os: "chromeos", arch: archFromUserAgent(s), mobile: false };
  if (/windows|win32|win64/i.test(s) || /^win/i.test(platform)) {
    const arch = archFromUserAgent(s);
    // 64-bit Windows browsers report Win64/WOW64; ARM devices mostly emulate x64 in the UA.
    return { os: "windows", arch, mobile: false };
  }
  if (/linux|x11/i.test(s) || /linux/i.test(platform)) {
    const arch = archFromUserAgent(`${s} ${platform}`);
    return { os: "linux", arch, mobile: false };
  }
  return { os: "unknown", arch: "unknown", mobile: false };
}

/** Map `userAgentData.platform` ("macOS", "Windows", "Linux", …) to an OS. */
export function osFromClientHint(platform: string | undefined): OS | null {
  switch ((platform ?? "").toLowerCase()) {
    case "macos":
      return "macos";
    case "windows":
      return "windows";
    case "linux":
      return "linux";
    case "chrome os":
    case "chromeos":
      return "chromeos";
    case "android":
      return "android";
    case "ios":
      return "ios";
    default:
      return null;
  }
}

/** Map the `architecture` + `bitness` client hints to an architecture. */
export function archFromClientHint(architecture: unknown, bitness?: unknown): Arch {
  const a = String(architecture ?? "").toLowerCase();
  if (a === "arm") return bitness === "32" ? "unknown" : "arm64";
  if (a === "x86") return bitness === "32" ? "unknown" : "x64";
  return "unknown";
}

/**
 * Guess a Mac's architecture from the WebGL renderer string. Firefox and
 * Chromium report "Apple M1", "Apple M3 Pro", "Intel(R) Iris(TM)", "AMD
 * Radeon Pro …"; Safari reports the generic "Apple GPU" and stays unknown.
 */
export function macArchFromRenderer(renderer: string | null | undefined): Arch {
  const r = renderer ?? "";
  if (/apple\s+m\d/i.test(r)) return "arm64";
  if (/intel|amd|radeon|nvidia|geforce/i.test(r)) return "x64";
  return "unknown";
}

/** Read the unmasked WebGL renderer name, if the browser exposes it. */
export function readWebglRenderer(doc: Document = document): string | null {
  try {
    const canvas = doc.createElement("canvas");
    const gl = (canvas.getContext("webgl") ?? canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return typeof name === "string" ? name : null;
  } catch {
    return null;
  }
}

export interface DetectOptions {
  /** Supplies the WebGL renderer for Macs whose architecture is unknown. */
  renderer?: () => string | null;
}

/** Detect the visitor's platform. Never throws. */
export async function detectPlatform(nav: NavigatorLike, options: DetectOptions = {}): Promise<Platform> {
  const base = detectFromUserAgent(nav.userAgent ?? "", nav.platform ?? "", nav.maxTouchPoints ?? 0);
  let result: Platform = { ...base };

  const uad = nav.userAgentData;
  if (uad) {
    const hinted = osFromClientHint(uad.platform);
    // iPads in desktop mode report "macOS" in client hints too; trust touch points over the hint.
    if (hinted && !(base.os === "ios" && hinted === "macos")) {
      result = { os: hinted, arch: result.arch, mobile: Boolean(uad.mobile) || hinted === "android" || hinted === "ios" };
    }
    if (typeof uad.getHighEntropyValues === "function" && isDesktop(result.os)) {
      try {
        const values = await uad.getHighEntropyValues(["architecture", "bitness"]);
        const arch = archFromClientHint(values.architecture, values.bitness);
        if (arch !== "unknown") result.arch = arch;
      } catch {
        /* hints refused: keep what the UA said */
      }
    }
  }

  if (result.os === "macos" && result.arch === "unknown" && options.renderer) {
    result.arch = macArchFromRenderer(options.renderer());
  }
  return result;
}

/** Dev-only override: `?os=windows&arch=x64` previews another visitor. */
export function platformOverride(search: string): Partial<Platform> | null {
  const params = new URLSearchParams(search);
  const os = params.get("os");
  const arch = params.get("arch");
  const validOS: OS[] = ["macos", "windows", "linux", "ios", "android", "chromeos", "unknown"];
  const validArch: Arch[] = ["arm64", "x64", "unknown"];
  const out: Partial<Platform> = {};
  if (os && (validOS as string[]).includes(os)) {
    out.os = os as OS;
    out.mobile = os === "ios" || os === "android";
  }
  if (arch && (validArch as string[]).includes(arch)) out.arch = arch as Arch;
  return Object.keys(out).length ? out : null;
}
