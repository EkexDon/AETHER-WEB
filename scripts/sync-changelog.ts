/**
 * Copies the app's CHANGELOG.md into content/ so /changelog/ can be rebuilt.
 *
 *   npm run sync-changelog [-- --app ../AETHER/AETHER-OS]
 */

import { copyFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const i = process.argv.indexOf("--app");
const app = resolve(root, (i >= 0 ? process.argv[i + 1] : undefined) ?? "../AETHER/AETHER-OS");
const source = join(app, "CHANGELOG.md");
if (!existsSync(source)) {
  console.error(`No CHANGELOG.md at ${source} — pass --app <path to the AETHER-OS checkout>.`);
  process.exit(1);
}
copyFileSync(source, join(root, "content", "CHANGELOG.md"));
console.log(`content/CHANGELOG.md ← ${source}`);
