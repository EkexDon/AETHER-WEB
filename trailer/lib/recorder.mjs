// Chrome DevTools screencast recorder. Every compositor frame is written as a
// JPEG together with its capture timestamp; scene boundaries are recorded as
// named marks on the same clock. render.mjs turns frames + marks into
// constant-frame-rate video using the real frame durations.
import fs from "node:fs";
import path from "node:path";
import { SCALE, VIEWPORT } from "./env.mjs";

/** Frames closer together than this are dropped (the output is 30 fps). */
const MIN_FRAME_GAP_S = 1 / 75;

export class Recorder {
  constructor(page, dir, { quality = 93 } = {}) {
    this.page = page;
    this.dir = dir;
    this.quality = quality;
    this.frames = [];
    this.marks = [];
    /** [t0, t1] wall-clock intervals in which the pointer was animated. */
    this.motions = [];
    /** Pointer samples [t, x, y] (CSS px) for the post-drawn pointer. */
    this.pointer = [];
    this.pending = new Set();
    this.lastWrite = Promise.resolve();
    this.lastT = -Infinity;
    this.count = 0;
    this.running = false;
  }

  async start() {
    fs.mkdirSync(path.join(this.dir, "frames"), { recursive: true });
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on("Page.screencastFrame", (f) => this.onFrame(f));
    await this.cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: this.quality,
      maxWidth: VIEWPORT.width * SCALE,
      maxHeight: VIEWPORT.height * SCALE,
      everyNthFrame: 1,
    });
    this.running = true;
    // Force a first frame even on a static page.
    await this.page.evaluate(() => window.__trailer && window.__trailer.ensure());
  }

  onFrame(f) {
    this.cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
    const t = f.metadata.timestamp;
    if (!this.running || typeof t !== "number") return;
    const data = Buffer.from(f.data, "base64");
    let file;
    let write;
    if (t - this.lastT < MIN_FRAME_GAP_S && this.frames.length) {
      // Too close to the previous frame: replace its content (never drop the
      // newest picture — it may be the one that stays on screen).
      file = this.frames[this.frames.length - 1].file;
      write = this.lastWrite.then(() => fs.promises.writeFile(path.join(this.dir, "frames", file), data));
    } else {
      this.lastT = t;
      file = `f${String(++this.count).padStart(6, "0")}.jpg`;
      this.frames.push({ file, t });
      write = fs.promises.writeFile(path.join(this.dir, "frames", file), data);
    }
    this.lastWrite = write.catch(() => {});
    this.pending.add(write);
    write.finally(() => this.pending.delete(write));
  }

  /** Wall-clock seconds, the same clock as the screencast frame timestamps. */
  now() {
    return Date.now() / 1000;
  }

  /** A named point on the frame clock; `data` carries camera, caption or key-cap details for render.mjs. */
  mark(name, data) {
    const m = { name, t: this.now() };
    if (data !== undefined) m.data = data;
    this.marks.push(m);
    return m;
  }

  motion(t0, t1) {
    this.motions.push([t0, t1]);
  }

  /** Where the pointer is now (CSS px); render.mjs draws it from these samples. `jump`: it got there without a path. */
  point(x, y, jump = false) {
    const s = [this.now(), Math.round(x * 100) / 100, Math.round(y * 100) / 100];
    if (jump) s.push(1);
    this.pointer.push(s);
  }

  async stop() {
    await new Promise((r) => setTimeout(r, 250));
    this.running = false;
    await this.cdp.send("Page.stopScreencast").catch(() => {});
    while (this.pending.size) await Promise.all([...this.pending]);
    const out = { viewport: VIEWPORT, scale: SCALE, frames: this.frames, marks: this.marks, motions: this.motions, pointer: this.pointer };
    fs.writeFileSync(path.join(this.dir, "recording.json"), JSON.stringify(out));
    await this.cdp.detach().catch(() => {});
    return out;
  }
}
