/**
 * Re-counts the numbers the landing page shows ("Built to be checked") in
 * the AETHER-OS checkout and compares them with STATS in src/lib/site.ts.
 *
 *   npm run check-stats [-- --app ../AETHER/AETHER-OS]
 *
 * Counts: workspaces in src/views/registry.tsx, commands in
 * `generate_handler!` in src-tauri/src/lib.rs, `#[test]` / `#[tokio::test]`
 * attributes under src-tauri/src (the README reports `cargo test` totals —
 * run it when this differs) and Vitest test files under src/. The Vitest
 * test total needs `npx vitest run` in the app and is only printed.
 * Exits 1 when a counted number differs from the site.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { STATS } from "../src/lib/site.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const i = process.argv.indexOf("--app");
const app = resolve(root, (i >= 0 ? process.argv[i + 1] : undefined) ?? "../AETHER/AETHER-OS");
if (!existsSync(join(app, "src-tauri", "src", "lib.rs"))) {
  console.error(`No AETHER-OS checkout at ${app} — pass --app <path>.`);
  process.exit(1);
}

function walk(dir: string, match: (name: string) => boolean, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "target" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, match, out);
    else if (match(name)) out.push(full);
  }
  return out;
}

function handlerCount(lib: string): number {
  const start = lib.indexOf("generate_handler!");
  const open = lib.indexOf("[", start);
  let depth = 0;
  let end = open;
  for (let k = open; k < lib.length; k++) {
    if (lib[k] === "[") depth++;
    else if (lib[k] === "]" && --depth === 0) {
      end = k;
      break;
    }
  }
  return lib
    .slice(open + 1, end)
    .replace(/\/\/.*$/gm, "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean).length;
}

// Entries of the VIEWS array: inline `{ mode: "…", … }` objects plus imported definitions (`exportView,`).
const registry = readFileSync(join(app, "src", "views", "registry.tsx"), "utf8");
const viewsStart = registry.search(/export const VIEWS\b/);
const views = registry.slice(viewsStart, registry.indexOf("\n];", viewsStart));
const workspaces = (views.match(/\bmode:\s*"/g) ?? []).length + (views.match(/^\s*[A-Za-z]+View,\s*$/gm) ?? []).length;
const commands = handlerCount(readFileSync(join(app, "src-tauri", "src", "lib.rs"), "utf8"));
const rustTests = walk(join(app, "src-tauri", "src"), (n) => n.endsWith(".rs")).reduce(
  (sum, file) => sum + (readFileSync(file, "utf8").match(/#\[(tokio::)?test\b/g) ?? []).length,
  0,
);
const testFiles = walk(join(app, "src"), (n) => /\.test\.tsx?$/.test(n)).length;

const rows: [string, number, number | string][] = [
  ["workspaces", workspaces, STATS.workspaces],
  ["backend commands", commands, STATS.backendCommands],
  ["Rust test attributes", rustTests, STATS.rustTests],
  ["Vitest test files", testFiles, STATS.frontendTestFiles],
];
let drift = false;
for (const [name, counted, site] of rows) {
  const same = counted === site;
  if (!same) drift = true;
  console.log(`${same ? "ok  " : "DIFF"} ${name.padEnd(22)} counted ${String(counted).padStart(5)}   site ${site}`);
}
console.log(`info Vitest tests          site ${STATS.frontendTests} — confirm with \`npx vitest run\` in ${app}`);
if (drift) {
  console.log("\nUpdate STATS in src/lib/site.ts and the numbers in index.html (a test keeps them in sync), or confirm the app's README totals.");
  process.exit(1);
}
