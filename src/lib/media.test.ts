import { describe, expect, it } from "vitest";
import { DEFAULT_ASPECT, MediaLibrary, kindFromPath, normalizeMediaPath, parseManifest, videoSourceOrder } from "./media.ts";

describe("normalizeMediaPath", () => {
  it("accepts every reasonable spelling of a media path", () => {
    for (const p of ["clips/a.mp4", "/clips/a.mp4", "./clips/a.mp4", "media/clips/a.mp4", "/media/clips/a.mp4", "public/media/clips/a.mp4", "clips\\a.mp4"]) {
      expect(normalizeMediaPath(p)).toBe("clips/a.mp4");
    }
  });
});

describe("parseManifest", () => {
  it("keeps valid entries and drops junk", () => {
    const m = parseManifest({
      files: [
        { path: "trailer.mp4", kind: "video", width: 1920, height: 1200, duration_s: 85.7, bytes: 9_000_000 },
        { path: "trailer-poster.jpg", width: 1920, height: 1200, duration_s: null },
        { kind: "video" },
        null,
        { path: "" },
      ],
    });
    expect(m.files).toHaveLength(2);
    expect(m.files[1]).toEqual({ path: "trailer-poster.jpg", kind: "image", width: 1920, height: 1200 });
  });

  it("survives anything that is not a manifest", () => {
    expect(parseManifest(null).files).toEqual([]);
    expect(parseManifest({ files: "nope" }).files).toEqual([]);
    expect(parseManifest([]).files).toEqual([]);
  });

  it("infers kinds from extensions", () => {
    expect(kindFromPath("a.webm")).toBe("video");
    expect(kindFromPath("a.JPG")).toBe("image");
    expect(kindFromPath("a.gif")).toBe("gif");
    expect(kindFromPath("a.vtt")).toBe("captions");
    expect(kindFromPath("a.txt")).toBe("other");
  });
});

describe("MediaLibrary.video", () => {
  const lib = new MediaLibrary(
    parseManifest({
      files: [
        { path: "trailer.mp4", width: 1920, height: 1200, duration_s: 85.77 },
        { path: "trailer.webm", width: 1920, height: 1200, duration_s: 85.77 },
        { path: "trailer-poster.jpg", width: 1920, height: 1200 },
        { path: "trailer.vtt" },
        { path: "clips/editor.webm" },
        { path: "clips/editor.jpg", width: 1280, height: 800 },
        { path: "hero-loop-poster.jpg" },
      ],
    }),
  );

  it("groups sources, poster, captions, size and duration", () => {
    const set = lib.video("trailer");
    expect(set?.mp4?.path).toBe("trailer.mp4");
    expect(set?.webm?.path).toBe("trailer.webm");
    expect(set?.poster?.path).toBe("trailer-poster.jpg");
    expect(set?.captions?.path).toBe("trailer.vtt");
    expect(set).toMatchObject({ width: 1920, height: 1200, duration: 85.77 });
  });

  it("uses a clip's <name>.jpg as poster and its size", () => {
    const set = lib.video("clips/editor");
    expect(set?.mp4).toBeUndefined();
    expect(set?.poster?.path).toBe("clips/editor.jpg");
    expect(set).toMatchObject({ width: 1280, height: 800 });
  });

  it("returns null without a playable file, even if a poster exists", () => {
    expect(lib.video("hero-loop")).toBeNull();
    expect(lib.video("clips/graph")).toBeNull();
    expect(new MediaLibrary(null).video("trailer")).toBeNull();
  });

  it("falls back to the app window's 16:10 frame when sizes are unknown", () => {
    const set = new MediaLibrary({ files: [{ path: "hero-loop.mp4" }] }).video("hero-loop");
    expect(set?.width && set.height && set.width / set.height).toBe(DEFAULT_ASPECT.width / DEFAULT_ASPECT.height);
  });
});

describe("videoSourceOrder", () => {
  const UA = {
    macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:131.0) Gecko/20100101 Firefox/131.0",
    macEdge: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0",
    iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1",
    winChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    linuxEpiphany: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 Epiphany/47",
    android: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  };

  it("puts the MP4 first for WebKit on Apple devices", () => {
    for (const ua of [UA.macSafari, UA.iphone, UA.iphoneChrome]) expect(videoSourceOrder(ua)).toEqual(["mp4", "webm"]);
    // iPadOS in desktop mode reports a Mac but has touch points.
    expect(videoSourceOrder(UA.macChrome.replace(/ Chrome\/[\d.]+/, ""), 5)).toEqual(["mp4", "webm"]);
  });

  it("puts the smaller WebM first everywhere else", () => {
    for (const ua of [UA.macChrome, UA.macFirefox, UA.macEdge, UA.winChrome, UA.linuxEpiphany, UA.android, ""]) {
      expect(videoSourceOrder(ua)).toEqual(["webm", "mp4"]);
    }
  });
});
