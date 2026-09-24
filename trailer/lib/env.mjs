// Environment for the recorder: paths, Chromium, the app's mock dev server
// and a browser context prepared like a returning user (wizard done, dark).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));

export const TRAILER_DIR = path.resolve(here, "..");
export const WEB_DIR = path.resolve(TRAILER_DIR, "..");
export const MEDIA_DIR = path.join(WEB_DIR, "public", "media");
export const WORK_DIR = path.join(TRAILER_DIR, ".work");
export const APP_DIR = path.resolve(process.env.AETHER_APP_DIR || path.join(WEB_DIR, "..", "AETHER", "AETHER-OS"));
export const APP_URL = process.env.AETHER_APP_URL || "http://127.0.0.1:1420/";
export const FFMPEG = process.env.FFMPEG || (fs.existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg");
export const FFPROBE = process.env.FFPROBE || (fs.existsSync("/opt/homebrew/bin/ffprobe") ? "/opt/homebrew/bin/ffprobe" : "ffprobe");

/** CSS viewport of every recording; frames are captured at 2x. */
export const VIEWPORT = { width: 1440, height: 900 };
export const SCALE = 2;

export function readAppVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(APP_DIR, "package.json"), "utf8")).version;
  } catch {
    return "0.2.0";
  }
}

/**
 * Playwright's own Chromium if it is installed, otherwise the newest cached
 * Chromium build in the ms-playwright cache (the CDP surface we use is stable
 * across versions), otherwise CHROMIUM_PATH.
 */
export function resolveChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try {
    const own = chromium.executablePath();
    if (own && fs.existsSync(own)) return own;
  } catch {
    /* not installed */
  }
  const cache =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    (process.platform === "darwin"
      ? path.join(os.homedir(), "Library", "Caches", "ms-playwright")
      : path.join(os.homedir(), ".cache", "ms-playwright"));
  const candidates = [];
  for (const dir of fs.existsSync(cache) ? fs.readdirSync(cache) : []) {
    const m = /^chromium-(\d+)$/.exec(dir);
    if (!m) continue;
    const base = path.join(cache, dir);
    for (const rel of [
      "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
      "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
      "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
      "chrome-linux64/chrome",
      "chrome-linux/chrome",
    ]) {
      const exe = path.join(base, rel);
      if (fs.existsSync(exe)) candidates.push({ rev: Number(m[1]), exe });
    }
  }
  candidates.sort((a, b) => b.rev - a.rev);
  if (candidates.length) return candidates[0].exe;
  throw new Error("No Chromium found. Run `npx playwright install chromium` in trailer/ or set CHROMIUM_PATH.");
}

async function httpOk(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Reuse a dev server that already answers on APP_URL (never stop it), or
 * start `npm run dev:mock` in the app repo and stop it again afterwards.
 */
export async function ensureMockServer() {
  if (await httpOk(APP_URL)) {
    console.log(`[server] reusing ${APP_URL}`);
    return { started: false, stop: async () => {} };
  }
  if (!fs.existsSync(path.join(APP_DIR, "package.json"))) {
    throw new Error(`AETHER-OS app not found at ${APP_DIR} (set AETHER_APP_DIR).`);
  }
  console.log(`[server] starting npm run dev:mock in ${APP_DIR}`);
  const child = spawn("npm", ["run", "dev:mock"], {
    cwd: APP_DIR,
    env: { ...process.env, VITE_AETHER_MOCK: "1", BROWSER: "none" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const deadline = Date.now() + 60_000;
  while (!(await httpOk(APP_URL))) {
    if (child.exitCode !== null) throw new Error(`dev:mock exited early:\n${log}`);
    if (Date.now() > deadline) throw new Error(`dev:mock did not answer on ${APP_URL} within 60 s:\n${log}`);
    await new Promise((r) => setTimeout(r, 400));
  }
  return {
    started: true,
    stop: async () => {
      try {
        if (process.platform !== "win32") process.kill(-child.pid, "SIGTERM");
        else child.kill();
      } catch {
        /* already gone */
      }
    },
  };
}

export async function launchBrowser({ forceScale = SCALE } = {}) {
  const executablePath = resolveChromium();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    // Without the forced scale the headless compositor renders (and
    // screencasts) at 1x even when the context emulates a 2x device.
    args: [...(forceScale ? [`--force-device-scale-factor=${forceScale}`] : []), "--hide-scrollbars", "--disable-lcd-text", "--font-render-hinting=none"],
  });
  console.log(`[browser] ${browser.version()} (${executablePath})`);
  return browser;
}

/**
 * A fresh context per recording pass: returning user (setup wizard done),
 * dark theme, teal accent, en-US, and a clock shifted to 10:24 local time on
 * the current day so Home greets "Good morning" and history times look like
 * a work day. Dates stay real; only the time of day moves.
 */
export async function newAppContext(browser, { clockHour = 10, clockMinute = 24 } = {}) {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    locale: "en-US",
    timezoneId: process.env.TRAILER_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin",
    colorScheme: "dark",
    reducedMotion: "no-preference",
  });
  const target = new Date();
  target.setHours(clockHour, clockMinute, 0, 0);
  await ctx.addInitScript((offset) => {
    const RealDate = Date;
    class ShiftedDate extends RealDate {
      constructor(...a) {
        if (a.length === 0) super(RealDate.now() + offset);
        else super(...a);
      }
      static now() {
        return RealDate.now() + offset;
      }
    }
    globalThis.Date = ShiftedDate;
  }, target.getTime() - Date.now());
  const version = readAppVersion();
  await ctx.addInitScript((v) => {
    try {
      localStorage.setItem(
        "aether-mock-onboarding",
        JSON.stringify({ completed_at: "2026-01-01T00:00:00Z", version_seen: v, skipped_steps: [] })
      );
      localStorage.setItem("aether-theme", "dark");
      localStorage.setItem("aether-accent", "teal");
      localStorage.setItem("aether-density", "comfortable");
      localStorage.setItem("aether-rail-expanded", "false");
      // A wider agent panel (a user setting: drag its edge) so answers wrap less.
      localStorage.setItem("aether-chat-width", "420");
      // A taller IDE terminal (a user setting: drag its divider), so the IDE shot is code over terminal, not empty editor.
      localStorage.setItem("ide-terminal-height", "400");
      // A returning user has pinned a few notes, so Home's Pinned card is not an empty state.
      const vault = "/Users/demo/Documents/Second-Brain";
      localStorage.setItem(
        "aether-pins",
        JSON.stringify([
          {
            id: "pinned",
            name: "Pinned",
            items: [
              { id: "pin-roadmap", kind: "note", ref: `${vault}/01-Projects/AETHER-OS Roadmap.md`, label: "AETHER-OS Roadmap" },
              { id: "pin-sync", kind: "note", ref: `${vault}/01-Projects/Local-first Sync.md`, label: "Local-first Sync" },
              { id: "pin-ollama", kind: "note", ref: `${vault}/03-Resources/Ollama Setup Tutorial.md`, label: "Ollama Setup Tutorial" },
            ],
          },
        ])
      );
    } catch {
      /* file:// pages (title cards) have no storage */
    }
  }, version);
  await ctx.addInitScript(mockStreamFilter);
  await ctx.addInitScript({ path: path.join(TRAILER_DIR, "lib", "overlay.js") });
  return ctx;
}

/**
 * The mock LLM ends every answer with "_Answered by <model> (mock mode)._"
 * so nobody mistakes the preview for a real model. The real app prints no
 * such line, so the recorder drops it from the stream (and nothing else):
 * the answer on screen is what the desktop app shows for the same reply.
 * Installed before the app loads; hooks the mock's event bus as soon as
 * `window.__AETHER_MOCK__` is assigned.
 */
function mockStreamFilter() {
  let real;
  const patch = (mock) => {
    const bus = mock && mock.events;
    if (!bus || bus.__trailerFiltered) return;
    const emit = bus.emit.bind(bus);
    let dropping = false;
    bus.emit = (event, payload) => {
      if (event === "llm-stream-chunk" && typeof payload === "string") {
        if (!dropping && /^\s*_(Answered|Antwort)\b/.test(payload)) dropping = true;
        if (dropping) {
          if (/\)\._/.test(payload)) dropping = false;
          window.__trailerDroppedChunks = (window.__trailerDroppedChunks || 0) + 1;
          return;
        }
      }
      return emit(event, payload);
    };
    bus.__trailerFiltered = true;
  };
  Object.defineProperty(window, "__AETHER_MOCK__", {
    configurable: true,
    enumerable: true,
    get: () => real,
    set: (v) => {
      real = v;
      try {
        patch(v);
      } catch {
        /* leave the mock untouched */
      }
    },
  });
}

/**
 * Demo-data touch-ups done through the mock's own IPC before a take (the
 * app repo is not modified): the seeded board task "Mock backend for
 * browser preview" would put the word "Mock" in a toast, so it gets the
 * name of what that work delivers; and the "Local-first Sync" note loses
 * its "# Local-first Sync" heading, which the editor would show right under
 * the identical note title.
 */
export async function prepareDemoData(page) {
  return page.evaluate(async () => {
    const m = window.__AETHER_MOCK__;
    const tasks = await m.invoke("cmd_list_tasks", {});
    const t = tasks.find((x) => x.title === "Mock backend for browser preview");
    if (t) {
      await m.invoke("cmd_update_task", {
        id: t.id,
        patch: { title: "Browser preview for design reviews", description: "Every view runs in a plain browser, so designers can review without a build." },
      });
    }
    const notes = await m.invoke("cmd_get_vault_notes", {});
    const sync = notes.find((n) => /\/01-Projects\/Local-first Sync\.md$/.test(n.path));
    let heading = false;
    if (sync) {
      const content = await m.invoke("cmd_get_note_content", { path: sync.path });
      const next = content.replace(/^# Local-first Sync\n\n/m, "");
      if (next !== content) {
        await m.invoke("cmd_write_note", { path: sync.path, content: next });
        heading = true;
      }
    }
    return { renamed: !!t, heading };
  });
}
