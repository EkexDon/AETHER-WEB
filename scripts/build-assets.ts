/**
 * Regenerates the static images in public/ from the app repository:
 *
 *   public/screens/<id>.webp, <id>-720.webp   tutorial screenshots (cwebp)
 *   public/icons/*                            favicons from src-tauri/icons (sips / cp)
 *   public/og-image.png                       1200 × 630 social card (headless Chrome)
 *
 * Usage: npm run assets [-- --app ../AETHER/AETHER-OS] [--only screens|icons|og]
 * Needs macOS tools (sips), cwebp (brew install webp) and Google Chrome.
 * The outputs are committed, so CI never runs this.
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SCREENS } from "../src/content/data.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const argValue = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const app = resolve(root, argValue("--app") ?? "../AETHER/AETHER-OS");
const only = argValue("--only");
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const run = (cmd: string, cmdArgs: string[]) => execFileSync(cmd, cmdArgs, { stdio: ["ignore", "ignore", "inherit"] });
const kb = (path: string) => `${Math.round(statSync(path).size / 1024)} kB`;

function screens(): void {
  const out = join(root, "public", "screens");
  mkdirSync(out, { recursive: true });
  for (const { id } of Object.values(SCREENS)) {
    const src = join(app, "docs", "tutorial", "images", `${id}.png`);
    if (!existsSync(src)) throw new Error(`Missing screenshot ${src}`);
    const full = join(out, `${id}.webp`);
    const half = join(out, `${id}-720.webp`);
    run("cwebp", ["-quiet", "-q", "82", "-m", "6", "-sharp_yuv", src, "-o", full]);
    run("cwebp", ["-quiet", "-q", "80", "-m", "6", "-sharp_yuv", "-resize", "720", "0", src, "-o", half]);
    console.log(`screens/${id}.webp ${kb(full)} · -720 ${kb(half)}`);
  }
}

function icons(): void {
  const out = join(root, "public", "icons");
  mkdirSync(out, { recursive: true });
  const iconDir = join(app, "src-tauri", "icons");
  copyFileSync(join(iconDir, "icon.svg"), join(out, "favicon.svg"));
  const master = join(iconDir, "icon.png"); // 512 × 512, rendered by `tauri icon` from icon.svg
  const sizes: [string, number][] = [
    ["favicon-32.png", 32],
    ["apple-touch-icon.png", 180],
    ["icon-192.png", 192],
    ["icon-512.png", 512],
  ];
  for (const [name, size] of sizes) {
    const dest = join(out, name);
    run("sips", ["-s", "format", "png", "-z", String(size), String(size), master, "--out", dest]);
    console.log(`icons/${name} ${kb(dest)}`);
  }
}

function og(): void {
  const template = readFileSync(join(root, "scripts", "og-card.html"), "utf8");
  const fonts = pathToFileURL(join(root, "node_modules", "@fontsource-variable")).href;
  const screen = pathToFileURL(join(app, "docs", "tutorial", "images", "00-hero.png")).href;
  const tmp = join(root, "node_modules", ".cache", "og");
  mkdirSync(tmp, { recursive: true });
  const card = join(tmp, "card.html");
  writeFileSync(card, template.replaceAll("{{fonts}}", fonts).replaceAll("{{screen}}", screen));
  const dest = join(root, "public", "og-image.png");
  run(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--window-size=1200,630",
    "--allow-file-access-from-files",
    "--virtual-time-budget=3000",
    `--screenshot=${dest}`,
    pathToFileURL(card).href,
  ]);
  rmSync(tmp, { recursive: true, force: true });
  console.log(`og-image.png ${kb(dest)}`);
}

if (!only || only === "screens") screens();
if (!only || only === "icons") icons();
if (!only || only === "og") og();
