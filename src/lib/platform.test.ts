import { describe, expect, it } from "vitest";
import {
  archFromClientHint,
  archFromUserAgent,
  detectFromUserAgent,
  detectPlatform,
  macArchFromRenderer,
  osFromClientHint,
  platformOverride,
} from "./platform.ts";

const UA = {
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:142.0) Gecko/20100101 Firefox/142.0",
  winChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  winArm: "Mozilla/5.0 (Windows NT 10.0; ARM64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  linuxFirefox: "Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0",
  linuxArm: "Mozilla/5.0 (X11; Linux aarch64; rv:142.0) Gecko/20100101 Firefox/142.0",
  ubuntu: "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  chromebook: "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
};

describe("detectFromUserAgent", () => {
  it("recognises Macs but leaves their CPU unknown (every Mac UA says Intel)", () => {
    for (const ua of [UA.macSafari, UA.macChrome, UA.macFirefox]) {
      expect(detectFromUserAgent(ua)).toEqual({ os: "macos", arch: "unknown", mobile: false });
    }
  });

  it("treats an iPad in desktop mode as iOS by its touch points", () => {
    expect(detectFromUserAgent(UA.macSafari, "MacIntel", 5)).toEqual({ os: "ios", arch: "arm64", mobile: true });
  });

  it("reads Windows architecture", () => {
    expect(detectFromUserAgent(UA.winChrome)).toEqual({ os: "windows", arch: "x64", mobile: false });
    expect(detectFromUserAgent(UA.winArm).arch).toBe("arm64");
  });

  it("reads Linux architecture, including distro-branded UAs", () => {
    expect(detectFromUserAgent(UA.linuxFirefox)).toEqual({ os: "linux", arch: "x64", mobile: false });
    expect(detectFromUserAgent(UA.linuxArm).arch).toBe("arm64");
    expect(detectFromUserAgent(UA.ubuntu).os).toBe("linux");
  });

  it("does not mistake Android (a Linux UA) or ChromeOS for desktop Linux", () => {
    expect(detectFromUserAgent(UA.android)).toMatchObject({ os: "android", mobile: true });
    expect(detectFromUserAgent(UA.chromebook).os).toBe("chromeos");
    expect(detectFromUserAgent(UA.iphone)).toMatchObject({ os: "ios", mobile: true });
  });

  it("falls back to unknown", () => {
    expect(detectFromUserAgent("")).toEqual({ os: "unknown", arch: "unknown", mobile: false });
    expect(detectFromUserAgent("", "Win32").os).toBe("windows");
  });
});

describe("helpers", () => {
  it("maps client hints", () => {
    expect(osFromClientHint("macOS")).toBe("macos");
    expect(osFromClientHint("Chrome OS")).toBe("chromeos");
    expect(osFromClientHint("Fuchsia")).toBeNull();
    expect(archFromClientHint("arm", "64")).toBe("arm64");
    expect(archFromClientHint("x86", "64")).toBe("x64");
    expect(archFromClientHint("x86", "32")).toBe("unknown");
    expect(archFromClientHint(undefined)).toBe("unknown");
  });

  it("reads architecture words from UA strings", () => {
    expect(archFromUserAgent("Linux aarch64")).toBe("arm64");
    expect(archFromUserAgent("WOW64")).toBe("x64");
    expect(archFromUserAgent("Macintosh")).toBe("unknown");
  });

  it("guesses a Mac's CPU from the WebGL renderer, but not from Safari's generic name", () => {
    expect(macArchFromRenderer("ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)")).toBe("arm64");
    expect(macArchFromRenderer("Apple M1")).toBe("arm64");
    expect(macArchFromRenderer("Intel(R) Iris(TM) Plus Graphics 655")).toBe("x64");
    expect(macArchFromRenderer("AMD Radeon Pro 5500M OpenGL Engine")).toBe("x64");
    expect(macArchFromRenderer("Apple GPU")).toBe("unknown");
    expect(macArchFromRenderer(null)).toBe("unknown");
  });
});

describe("detectPlatform", () => {
  it("uses high-entropy client hints for the architecture", async () => {
    const platform = await detectPlatform({
      userAgent: UA.macChrome,
      userAgentData: { platform: "macOS", mobile: false, getHighEntropyValues: async () => ({ architecture: "arm", bitness: "64" }) },
    });
    expect(platform).toEqual({ os: "macos", arch: "arm64", mobile: false });
  });

  it("survives refused hints and falls back to the WebGL renderer on Macs", async () => {
    const platform = await detectPlatform(
      {
        userAgent: UA.macChrome,
        userAgentData: {
          platform: "macOS",
          getHighEntropyValues: async () => {
            throw new Error("denied");
          },
        },
      },
      { renderer: () => "Intel Iris OpenGL Engine" },
    );
    expect(platform.arch).toBe("x64");
  });

  it("keeps Safari Macs unknown when the renderer is generic", async () => {
    expect(await detectPlatform({ userAgent: UA.macSafari }, { renderer: () => "Apple GPU" })).toEqual({ os: "macos", arch: "unknown", mobile: false });
  });

  it("does not let client hints turn an iPad back into a Mac", async () => {
    const platform = await detectPlatform({ userAgent: UA.macSafari, maxTouchPoints: 5, userAgentData: { platform: "macOS" } });
    expect(platform.os).toBe("ios");
  });

  it("marks Android client hints as mobile", async () => {
    expect(await detectPlatform({ userAgent: UA.android, userAgentData: { platform: "Android", mobile: true } })).toMatchObject({ os: "android", mobile: true });
  });
});

describe("platformOverride", () => {
  it("parses valid values only", () => {
    expect(platformOverride("?os=windows&arch=arm64")).toEqual({ os: "windows", mobile: false, arch: "arm64" });
    expect(platformOverride("?os=android")).toEqual({ os: "android", mobile: true });
    expect(platformOverride("?os=beos")).toBeNull();
    expect(platformOverride("")).toBeNull();
  });
});
