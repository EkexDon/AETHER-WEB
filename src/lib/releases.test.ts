import { describe, expect, it, vi } from "vitest";
import { FIXTURE_RELEASE_JSON, FIXTURE_SPLIT_RELEASE_JSON } from "./fixture.ts";
import {
  CACHE_KEY,
  CACHE_TTL_MS,
  archFromName,
  classifyAsset,
  classifyAssets,
  fetchLatestRelease,
  installersFor,
  installerSummary,
  interpretListResponse,
  interpretResponse,
  parseRelease,
  pickInstaller,
  type Installer,
  type ReleaseAsset,
} from "./releases.ts";

const asset = (name: string, size = 1000): ReleaseAsset => ({ name, size, url: `https://example.test/${name}` });
const installers = (...names: string[]): Installer[] => classifyAssets(names.map((n) => asset(n))).installers;

const ALL = [
  "AETHER-OS_0.2.0_universal.dmg",
  "AETHER-OS_0.2.0_aarch64.dmg",
  "AETHER-OS_0.2.0_x64.dmg",
  "AETHER-OS_0.2.0_x64-setup.exe",
  "AETHER-OS_0.2.0_x64_en-US.msi",
  "AETHER-OS_0.2.0_amd64.AppImage",
  "AETHER-OS_0.2.0_amd64.deb",
  "AETHER-OS-0.2.0-1.x86_64.rpm",
];

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe("classifyAsset", () => {
  it("recognises every tauri-action bundle name", () => {
    expect(classifyAsset("AETHER-OS_0.2.0_universal.dmg")).toEqual({ os: "macos", format: "dmg" });
    expect(classifyAsset("AETHER-OS_0.2.0_x64-setup.exe")).toEqual({ os: "windows", format: "exe" });
    expect(classifyAsset("AETHER-OS_0.2.0_x64_en-US.msi")).toEqual({ os: "windows", format: "msi" });
    expect(classifyAsset("AETHER-OS_0.2.0_amd64.AppImage")).toEqual({ os: "linux", format: "appimage" });
    expect(classifyAsset("AETHER-OS_0.2.0_amd64.deb")).toEqual({ os: "linux", format: "deb" });
    expect(classifyAsset("AETHER-OS-0.2.0-1.x86_64.rpm")).toEqual({ os: "linux", format: "rpm" });
    expect(classifyAsset("SHA256SUMS.txt")).toBe("checksums");
    expect(classifyAsset("sha256sums")).toBe("checksums");
  });

  it("ignores updater archives, signatures and manifests", () => {
    for (const name of ["AETHER-OS_universal.app.tar.gz", "AETHER-OS_0.2.0_amd64.AppImage.tar.gz", "AETHER-OS_0.2.0_x64-setup.exe.sig", "latest.json", "notes.md"]) {
      expect(classifyAsset(name)).toBeNull();
    }
  });

  it("reads the architecture from names", () => {
    expect(archFromName("AETHER-OS_0.2.0_universal.dmg")).toBe("universal");
    expect(archFromName("AETHER-OS_0.2.0_aarch64.dmg")).toBe("arm64");
    expect(archFromName("AETHER-OS_0.2.0_arm64-setup.exe")).toBe("arm64");
    expect(archFromName("AETHER-OS-0.2.0-1.x86_64.rpm")).toBe("x64");
    expect(archFromName("AETHER-OS_0.2.0_amd64.deb")).toBe("x64");
    expect(archFromName("AETHER-OS_0.2.0.dmg")).toBe("unknown");
  });
});

describe("pickInstaller", () => {
  const all = installers(...ALL);

  it("prefers the universal DMG for every Mac", () => {
    for (const arch of ["arm64", "x64", "unknown"] as const) {
      expect(pickInstaller(all, { os: "macos", arch }).primary?.name).toBe("AETHER-OS_0.2.0_universal.dmg");
    }
    expect(pickInstaller(all, { os: "macos", arch: "unknown" }).otherMacArch).toBeNull();
  });

  it("falls back to the matching architecture without a universal build", () => {
    const split = installers("AETHER-OS_0.2.0_aarch64.dmg", "AETHER-OS_0.2.0_x64.dmg");
    expect(pickInstaller(split, { os: "macos", arch: "arm64" }).primary?.arch).toBe("arm64");
    expect(pickInstaller(split, { os: "macos", arch: "x64" }).primary?.arch).toBe("x64");
    const unknown = pickInstaller(split, { os: "macos", arch: "unknown" });
    expect(unknown.primary?.arch).toBe("arm64");
    expect(unknown.otherMacArch?.arch).toBe("x64");
  });

  it("never offers an Apple Silicon build to an Intel Mac", () => {
    const armOnly = installers("AETHER-OS_0.2.0_aarch64.dmg");
    expect(pickInstaller(armOnly, { os: "macos", arch: "x64" }).primary).toBeNull();
    const intelOnly = installers("AETHER-OS_0.2.0_x64.dmg");
    expect(pickInstaller(intelOnly, { os: "macos", arch: "arm64" }).primary?.arch).toBe("x64"); // Rosetta 2
  });

  it("prefers the setup EXE over the MSI on Windows", () => {
    const pick = pickInstaller(all, { os: "windows", arch: "x64" });
    expect(pick.primary?.format).toBe("exe");
    expect(pick.alternatives.map((i) => i.format)).toEqual(["msi"]);
    expect(pickInstaller(installers("AETHER-OS_0.2.0_x64_en-US.msi"), { os: "windows", arch: "unknown" }).primary?.format).toBe("msi");
  });

  it("lets Windows on Arm use x64 builds but prefers native ones", () => {
    expect(pickInstaller(all, { os: "windows", arch: "arm64" }).primary?.name).toBe("AETHER-OS_0.2.0_x64-setup.exe");
    const withArm = installers("AETHER-OS_0.2.0_x64-setup.exe", "AETHER-OS_0.2.0_arm64-setup.exe");
    expect(pickInstaller(withArm, { os: "windows", arch: "arm64" }).primary?.arch).toBe("arm64");
    expect(pickInstaller(withArm, { os: "windows", arch: "x64" }).primary?.arch).toBe("x64");
  });

  it("orders Linux AppImage > deb > rpm and skips foreign architectures", () => {
    const pick = pickInstaller(all, { os: "linux", arch: "x64" });
    expect(pick.primary?.format).toBe("appimage");
    expect(pick.alternatives.map((i) => i.format)).toEqual(["deb", "rpm"]);
    expect(pickInstaller(installers("AETHER-OS_0.2.0_amd64.deb", "AETHER-OS-0.2.0-1.x86_64.rpm"), { os: "linux", arch: "unknown" }).primary?.format).toBe("deb");
    expect(pickInstaller(all, { os: "linux", arch: "arm64" }).primary).toBeNull();
  });

  it("returns nothing for systems without builds", () => {
    expect(pickInstaller(all, { os: "chromeos", arch: "x64" }).primary).toBeNull();
    expect(pickInstaller(all, { os: "ios", arch: "arm64" }).primary).toBeNull();
    expect(pickInstaller([], { os: "macos", arch: "arm64" }).primary).toBeNull();
  });
});

describe("labels and grouping", () => {
  it("summarises installers", () => {
    const [universal] = installers("AETHER-OS_0.2.0_universal.dmg");
    const [deb] = installers("AETHER-OS_0.2.0_amd64.deb");
    expect(universal && installerSummary(universal)).toBe("Apple Silicon + Intel · .dmg");
    expect(deb && installerSummary(deb)).toBe("x64 · .deb");
  });

  it("lists one OS in display order", () => {
    expect(installersFor(installers(...ALL), "macos").map((i) => i.arch)).toEqual(["universal", "arm64", "x64"]);
    expect(installersFor(installers(...ALL), "linux").map((i) => i.format)).toEqual(["appimage", "deb", "rpm"]);
  });

  it("finds the checksum file", () => {
    expect(classifyAssets([asset("SHA256SUMS.txt"), asset("x.dmg")]).checksums?.name).toBe("SHA256SUMS.txt");
  });
});

describe("parseRelease", () => {
  it("parses the GitHub payload", () => {
    const release = parseRelease(FIXTURE_RELEASE_JSON);
    expect(release?.version).toBe("0.2.0");
    expect(release?.assets).toHaveLength(8);
    expect(release?.assets[0]?.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("matches what the release workflow attaches: one installer per format, plus checksums", () => {
    const release = parseRelease(FIXTURE_RELEASE_JSON);
    if (!release) throw new Error("fixture must parse");
    const { installers, checksums } = classifyAssets(release.assets);
    expect(installers.map((i) => `${i.os}:${i.format}:${i.arch}`).sort()).toEqual(
      ["linux:appimage:x64", "linux:deb:x64", "linux:rpm:x64", "macos:dmg:universal", "windows:exe:x64", "windows:msi:x64"].sort(),
    );
    expect(checksums?.name).toBe("SHA256SUMS.txt");
    // The per-arch variant only swaps the Mac builds.
    const split = parseRelease(FIXTURE_SPLIT_RELEASE_JSON);
    const macs = classifyAssets(split?.assets ?? []).installers.filter((i) => i.os === "macos");
    expect(macs.map((i) => i.arch).sort()).toEqual(["arm64", "x64"]);
  });

  it("drops incomplete uploads and malformed assets", () => {
    const release = parseRelease({
      tag_name: "v1.0.0",
      assets: [{ name: "a.dmg", browser_download_url: "u", state: "starter" }, { name: "b.dmg" }, null, { name: "c.dmg", browser_download_url: "u", size: 5, digest: "md5:x" }],
    });
    expect(release?.assets).toEqual([{ name: "c.dmg", size: 5, url: "u" }]);
    expect(release?.name).toBe("v1.0.0");
  });

  it("rejects non-releases", () => {
    expect(parseRelease(null)).toBeNull();
    expect(parseRelease({ message: "Not Found" })).toBeNull();
  });
});

describe("interpretResponse", () => {
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

  it("maps 404 to 'no release yet'", async () => {
    expect(await interpretResponse(json(404, { message: "Not Found" }))).toEqual({ status: "none" });
  });

  it("recognises the rate limit", async () => {
    expect(await interpretResponse(json(403, {}, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1800000000" }))).toEqual({
      status: "rate-limited",
      resetAt: 1_800_000_000_000,
    });
    expect(await interpretResponse(json(429, {}))).toEqual({ status: "rate-limited", resetAt: null });
    expect((await interpretResponse(json(403, {}))).status).toBe("error");
  });

  it("reports server errors and bad bodies", async () => {
    expect((await interpretResponse(json(502, {}))).status).toBe("error");
    expect((await interpretResponse(new Response("<html>", { status: 200 }))).status).toBe("error");
    expect((await interpretResponse(json(200, { hello: 1 }))).status).toBe("error");
  });

  it("parses a release", async () => {
    const result = await interpretResponse(json(200, FIXTURE_RELEASE_JSON));
    expect(result.status).toBe("ok");
  });
});

describe("interpretListResponse", () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  it("treats an empty list as 'no release yet'", async () => {
    expect(await interpretListResponse(json(200, []))).toEqual({ status: "none" });
  });

  it("takes the newest release when it is stable", async () => {
    const result = await interpretListResponse(json(200, [FIXTURE_RELEASE_JSON]));
    expect(result).toMatchObject({ status: "ok", release: { version: "0.2.0" } });
  });

  it("defers to /releases/latest when the newest one is a pre-release", async () => {
    expect(await interpretListResponse(json(200, [{ ...FIXTURE_RELEASE_JSON, prerelease: true }]))).toBe("ask-latest");
  });

  it("shares the status handling", async () => {
    expect(await interpretListResponse(json(404, {}))).toEqual({ status: "none" });
    expect((await interpretListResponse(json(200, { not: "a list" })) as { status: string }).status).toBe("error");
  });
});

describe("fetchLatestRelease", () => {
  const LIST = "https://api.github.com/repos/EkexDon/AETHER-OS/releases?per_page=1";
  const LATEST = "https://api.github.com/repos/EkexDon/AETHER-OS/releases/latest";
  const okFetch = () =>
    vi.fn(async (url: string | URL | Request) =>
      new Response(JSON.stringify(String(url) === LIST ? [FIXTURE_RELEASE_JSON] : FIXTURE_RELEASE_JSON), { status: 200 }),
    );

  it("asks for the newest release first and needs one request when it is stable", async () => {
    const fetchImpl = okFetch();
    expect((await fetchLatestRelease({ fetchImpl })).status).toBe("ok");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(LIST, expect.objectContaining({ headers: { Accept: "application/vnd.github+json" } }));
  });

  it("skips pre-releases through /releases/latest", async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) =>
      String(url) === LIST
        ? new Response(JSON.stringify([{ ...FIXTURE_RELEASE_JSON, tag_name: "v0.3.0-rc.1", prerelease: true }]), { status: 200 })
        : new Response(JSON.stringify(FIXTURE_RELEASE_JSON), { status: 200 }),
    );
    const result = await fetchLatestRelease({ fetchImpl });
    expect(result).toMatchObject({ status: "ok", release: { version: "0.2.0" } });
    expect(fetchImpl).toHaveBeenLastCalledWith(LATEST, expect.anything());

    const onlyPre = vi.fn(async (url: string | URL | Request) =>
      String(url) === LIST ? new Response(JSON.stringify([{ ...FIXTURE_RELEASE_JSON, prerelease: true }]), { status: 200 }) : new Response("{}", { status: 404 }),
    );
    expect(await fetchLatestRelease({ fetchImpl: onlyPre })).toEqual({ status: "none" });
  });

  it("caches successful lookups for ten minutes", async () => {
    const storage = new MemoryStorage();
    const fetchImpl = okFetch();
    let now = 1_000_000;
    const first = await fetchLatestRelease({ fetchImpl, storage, now: () => now });
    expect(first.status).toBe("ok");
    now += CACHE_TTL_MS - 1;
    const second = await fetchLatestRelease({ fetchImpl, storage, now: () => now });
    expect(second).toMatchObject({ status: "ok", fromCache: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now += 2;
    await fetchLatestRelease({ fetchImpl, storage, now: () => now });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("caches 'no release yet' but not network errors", async () => {
    const storage = new MemoryStorage();
    const empty = vi.fn(async () => new Response("[]", { status: 200 }));
    expect(await fetchLatestRelease({ fetchImpl: empty, storage, now: () => 1 })).toEqual({ status: "none" });
    await fetchLatestRelease({ fetchImpl: empty, storage, now: () => 2 });
    expect(empty).toHaveBeenCalledTimes(1);

    const broken = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const other = new MemoryStorage();
    expect(await fetchLatestRelease({ fetchImpl: broken, storage: other, now: () => 1 })).toEqual({ status: "error", message: "Could not reach GitHub" });
    expect(other.data.has(CACHE_KEY)).toBe(false);
  });

  it("forgets a cached rate limit once it has reset", async () => {
    const storage = new MemoryStorage();
    storage.setItem(CACHE_KEY, JSON.stringify({ savedAt: 0, result: { status: "rate-limited", resetAt: 100 } }));
    const fetchImpl = okFetch();
    expect((await fetchLatestRelease({ fetchImpl, storage, now: () => 50 })).status).toBe("rate-limited");
    expect((await fetchLatestRelease({ fetchImpl, storage, now: () => 150 })).status).toBe("ok");
  });

  it("short-circuits when the browser is offline", async () => {
    const fetchImpl = okFetch();
    expect(await fetchLatestRelease({ fetchImpl, online: false })).toEqual({ status: "offline" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("times out", async () => {
    const hanging = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const result = await fetchLatestRelease({ fetchImpl: hanging as unknown as typeof fetch, timeoutMs: 10 });
    expect(result).toEqual({ status: "error", message: "GitHub did not answer in time" });
  });

  it("ignores corrupt cache entries and blocked storage", async () => {
    const storage = new MemoryStorage();
    storage.setItem(CACHE_KEY, "{not json");
    expect((await fetchLatestRelease({ fetchImpl: okFetch(), storage })).status).toBe("ok");
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect((await fetchLatestRelease({ fetchImpl: okFetch(), storage: blocked })).status).toBe("ok");
  });

});
