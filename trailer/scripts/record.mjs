#!/usr/bin/env node
// npm run record — records one take of the storyboard from the real app UI
// in mock mode, plus the two title cards (which show real screenshots of the
// app taken in the warm-up), then renders every output into public/media/.
// Captions, key caps and camera moves are marks in the take; render.mjs
// adds them in post, so the trailer and the clean clips come from the same
// footage.
//
//   node scripts/record.mjs                # everything
//   node scripts/record.mjs --only=take    # one part: cards | take
//   node scripts/record.mjs --no-render    # record only (render: npm run render)
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { APP_URL, TRAILER_DIR, WORK_DIR, ensureMockServer, launchBrowser, newAppContext, prepareDemoData, readAppVersion } from "../lib/env.mjs";
import { Recorder } from "../lib/recorder.mjs";
import { Director } from "../lib/director.mjs";
import { runScenes } from "../lib/scenes.mjs";

const args = new Set(process.argv.slice(2));
const only = [...args].find((a) => a.startsWith("--only="))?.slice(7).split(",");
const want = (name) => !only || only.includes(name);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STILLS = path.join(WORK_DIR, "stills");

async function recordCard(browser, name, holdMs, still) {
  const dir = path.join(WORK_DIR, `card-${name}`);
  fs.rmSync(dir, { recursive: true, force: true });
  const ctx = await newAppContext(browser);
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(path.join(TRAILER_DIR, "cards", `${name}.html`)).href);
  const shot = still && fs.existsSync(still) ? pathToFileURL(still).href : null;
  await page.evaluate(
    async ([v, src]) => {
      document.querySelectorAll("[data-version]").forEach((el) => (el.textContent = v));
      if (src) {
        const img = document.querySelector(".shot img");
        img.src = src;
        await img.decode();
        document.documentElement.classList.add("has-shot");
      }
      await document.fonts.ready;
    },
    [readAppVersion(), shot]
  );
  await sleep(300);
  const rec = new Recorder(page, dir);
  await rec.start();
  await sleep(250);
  rec.mark(`scene:${name}:start`);
  await page.evaluate(() => document.documentElement.classList.add("play"));
  await sleep(holdMs);
  rec.mark(`scene:${name}:end`);
  await rec.stop();
  await ctx.close();
  console.log(`  · ${name.padEnd(12)} ${(holdMs / 1000).toFixed(1)} s${shot ? ` (with ${path.basename(still)})` : ""}`);
}

/**
 * Load every lazy view once in a throwaway context so Vite has transformed
 * them, and keep two screenshots of the real UI for the cards.
 */
async function warmUp(browser) {
  fs.mkdirSync(STILLS, { recursive: true });
  const ctx = await newAppContext(browser);
  const page = await ctx.newPage();
  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await page.locator("nav.nav-rail").waitFor();
  await prepareDemoData(page);
  const rail = (label) => page.locator(`nav[aria-label="Workspaces"] [aria-label="${label}"]`).first();
  for (const label of ["Graph", "Notes", "Note Tasks", "Calendar", "IDE", "Terminal", "Plugins", "History", "Sync & Backup", "Home"]) {
    await rail(label).click();
    await sleep(label === "IDE" ? 400 : 900);
    if (label === "IDE") {
      // Open a file once so Monaco and its workers are loaded before the take.
      const main = page.locator("main");
      const project = main.getByText("aether-demo-app", { exact: true }).first();
      await project.waitFor({ state: "visible", timeout: 20_000 });
      await project.click();
      await main.getByText("src", { exact: true }).first().click({ timeout: 20_000 });
      await main.getByText("App.tsx", { exact: true }).first().click({ timeout: 20_000 });
      await page.locator(".monaco-editor").first().waitFor({ timeout: 30_000 });
      // Still for the outro card: the IDE with a file open.
      await sleep(1200);
      await page.mouse.move(-10, -10);
      await page.screenshot({ path: path.join(STILLS, "ide.png") });
    }
  }
  await page.keyboard.press("Meta+k");
  await sleep(600);
  await page.keyboard.press("Escape");
  // Still for the intro card: Home with the agent open.
  await sleep(600);
  if (!(await page.locator(".agent-chat").isVisible())) {
    await page.keyboard.press("Meta+j");
    await sleep(600);
  }
  await page.mouse.move(-10, -10);
  await page.screenshot({ path: path.join(STILLS, "home.png") });
  await ctx.close();
}

/** The take is one continuous recording; if anything in it fails, it is recorded again. */
async function recordTakeWithRetry(browser, attempts = 2) {
  for (let i = 1; ; i++) {
    try {
      return await recordTake(browser);
    } catch (err) {
      if (i >= attempts) throw err;
      console.warn(`  ! take ${i} failed (${err.message.split("\n")[0]}), recording again`);
    }
  }
}

async function recordTake(browser) {
  const dir = path.join(WORK_DIR, "take");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await newAppContext(browser);
  const page = await ctx.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) problems.push(`console.error: ${m.text()}`);
  });
  await page.goto(APP_URL, { waitUntil: "networkidle" });
  await page.locator("nav.nav-rail").waitFor();
  const mock = await page.evaluate(() => typeof window.__AETHER_MOCK__ === "object");
  if (!mock) throw new Error(`${APP_URL} is not running in mock mode (start it with npm run dev:mock).`);
  const demo = await prepareDemoData(page);
  if (!demo.renamed) console.warn("  ! demo task to rename not found (mock data changed?)");
  if (!demo.heading) console.warn("  ! heading of the Local-first Sync note not found (mock data changed?)");
  await page.evaluate(() => document.fonts.ready);
  await sleep(1200);

  const rec = new Recorder(page, dir);
  await rec.start();
  const d = new Director(page, rec, { seed: 11 });
  try {
    await runScenes(d, page);
    await d.flush();
  } catch (err) {
    await page.screenshot({ path: path.join(dir, "failure.png") }).catch(() => {});
    await rec.stop().catch(() => {});
    await ctx.close();
    throw err;
  }
  await rec.stop();
  const dropped = await page.evaluate(() => window.__trailerDroppedChunks || 0).catch(() => 0);
  const leaked = await page.evaluate(() => /\(mock mode\)|Mock-Modus/.test(document.body.innerText)).catch(() => false);
  if (leaked) problems.push("mock-mode footer visible in the page");
  fs.writeFileSync(path.join(dir, "problems.log"), problems.join("\n"));
  if (problems.length) console.warn(`  ! ${problems.length} page error(s), see ${path.relative(TRAILER_DIR, dir)}/problems.log`);
  await ctx.close();
  const total = d.scenes.reduce((s, x) => s + x.seconds, 0);
  console.log(`  = ${d.scenes.length} scenes, ${total.toFixed(1)} s of footage; ${dropped} mock footer chunk(s) dropped`);
}

const server = await ensureMockServer();
const browser = await launchBrowser();
try {
  fs.mkdirSync(WORK_DIR, { recursive: true });
  if (want("take") || want("cards")) {
    console.log("[record] warming up views");
    await warmUp(browser);
  }
  if (want("cards")) {
    console.log("[record] title cards");
    await recordCard(browser, "intro", 3900, path.join(STILLS, "home.png"));
    await recordCard(browser, "outro", 4600, path.join(STILLS, "ide.png"));
  }
  if (want("take")) {
    console.log("[record] take");
    await recordTakeWithRetry(browser);
  }
} finally {
  await browser.close();
  await server.stop();
}

if (!args.has("--no-render")) {
  const r = spawnSync(process.execPath, [path.join(TRAILER_DIR, "scripts", "render.mjs")], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
