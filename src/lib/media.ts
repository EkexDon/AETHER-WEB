/**
 * The media contract with the trailer recorder (public/media/):
 *
 *   trailer.{mp4,webm} + trailer-poster.jpg          60–90 s, 1920 px
 *   hero-loop.{mp4,webm} + hero-loop-poster.jpg      12–18 s loop, ~1600 px
 *   aether-os-demo.gif                               10–15 s, 960 px
 *   clips/<name>.{mp4,webm,jpg}                      4–8 s, 1280 px
 *   manifest.json  { files: [{ path, kind, width, height, duration_s, bytes }] }
 *
 * Every consumer asks this library what exists and falls back to the
 * tutorial screenshots when a file is missing, so the site works before,
 * during and after the recording.
 */

export interface MediaFile {
  path: string;
  kind?: string;
  width?: number;
  height?: number;
  duration_s?: number;
  bytes?: number;
}

export interface MediaManifest {
  files: MediaFile[];
}

export interface VideoSet {
  stem: string;
  mp4?: MediaFile;
  webm?: MediaFile;
  poster?: MediaFile;
  captions?: MediaFile;
  width: number;
  height: number;
  duration?: number;
}

/** "public/media/clips/a.mp4", "/media/clips/a.mp4", "./clips/a.mp4" → "clips/a.mp4". */
export function normalizeMediaPath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .replace(/^public\//, "")
    .replace(/^media\//, "");
}

export function kindFromPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "mp4" || ext === "webm") return "video";
  if (ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp") return "image";
  if (ext === "gif") return "gif";
  if (ext === "vtt") return "captions";
  return "other";
}

/** Parse manifest JSON defensively; unknown shapes yield an empty manifest. */
export function parseManifest(json: unknown): MediaManifest {
  const files: MediaFile[] = [];
  const list = json && typeof json === "object" && Array.isArray((json as { files?: unknown }).files) ? (json as { files: unknown[] }).files : [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const f = raw as Record<string, unknown>;
    if (typeof f.path !== "string" || !f.path) continue;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined);
    const file: MediaFile = { path: normalizeMediaPath(f.path), kind: typeof f.kind === "string" ? f.kind : kindFromPath(f.path) };
    const width = num(f.width);
    const height = num(f.height);
    const duration = num(f.duration_s);
    const bytes = num(f.bytes);
    if (width) file.width = width;
    if (height) file.height = height;
    if (duration) file.duration_s = duration;
    if (bytes) file.bytes = bytes;
    files.push(file);
  }
  return { files };
}

/** Default frame when the manifest does not know a size: the app window is 1440 × 900. */
export const DEFAULT_ASPECT = { width: 16, height: 10 } as const;

export class MediaLibrary {
  private readonly byPath = new Map<string, MediaFile>();

  constructor(manifest: MediaManifest | null) {
    for (const file of manifest?.files ?? []) this.byPath.set(normalizeMediaPath(file.path), file);
  }

  get size(): number {
    return this.byPath.size;
  }

  get(path: string): MediaFile | undefined {
    return this.byPath.get(normalizeMediaPath(path));
  }

  has(path: string): boolean {
    return this.byPath.has(normalizeMediaPath(path));
  }

  /**
   * The playable set for a stem ("trailer", "hero-loop", "clips/editor"),
   * or `null` when neither an MP4 nor a WebM exists.
   */
  video(stem: string): VideoSet | null {
    const s = normalizeMediaPath(stem);
    const mp4 = this.get(`${s}.mp4`);
    const webm = this.get(`${s}.webm`);
    if (!mp4 && !webm) return null;
    const poster = this.get(`${s}-poster.jpg`) ?? this.get(`${s}.jpg`) ?? this.get(`${s}-poster.webp`) ?? this.get(`${s}.webp`);
    const captions = this.get(`${s}.vtt`) ?? this.get(`${s}.en.vtt`);
    const sized = [mp4, webm, poster].find((f) => f?.width && f?.height);
    const set: VideoSet = {
      stem: s,
      width: sized?.width ?? DEFAULT_ASPECT.width * 100,
      height: sized?.height ?? DEFAULT_ASPECT.height * 100,
    };
    if (mp4) set.mp4 = mp4;
    if (webm) set.webm = webm;
    if (poster) set.poster = poster;
    if (captions) set.captions = captions;
    const duration = mp4?.duration_s ?? webm?.duration_s;
    if (duration) set.duration = duration;
    return set;
  }
}

export type VideoFormat = "mp4" | "webm";

/**
 * Order of the <source> elements. Browsers take the first one they can play,
 * so the order decides the codec: Safari on macOS and every iOS browser (all
 * WebKit) get the H.264 MP4 first — WebKit's VP9 support depends on the OS
 * version and hardware — and everything else gets the smaller VP9 WebM first,
 * with the other format as the fallback.
 */
export function videoSourceOrder(userAgent: string, maxTouchPoints = 0): VideoFormat[] {
  const ua = userAgent || "";
  const ios = /\b(iPhone|iPad|iPod)\b/.test(ua) || (/\bMacintosh\b/.test(ua) && maxTouchPoints > 1);
  const macSafari = /\bMacintosh\b/.test(ua) && /AppleWebKit/.test(ua) && !/(Chrome|Chromium|CriOS|Edg|EdgA|OPR|Firefox|FxiOS)\//.test(ua);
  return ios || macSafari ? ["mp4", "webm"] : ["webm", "mp4"];
}

/** File names the contract defines, used to discover media without a manifest. */
export const CONTRACT_STEMS = [
  "trailer",
  "hero-loop",
  "clips/launcher",
  "clips/editor",
  "clips/ai-agent",
  "clips/graph",
  "clips/tasks",
  "clips/ide-terminal",
  "clips/plugins",
  "clips/themes",
] as const;
