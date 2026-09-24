/**
 * Build-time view of public/media/. Reads manifest.json when present, keeps
 * only entries whose files exist, and — while the recorder has not written a
 * manifest yet — discovers contract files by name (sizes unknown).
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { CONTRACT_STEMS, kindFromPath, parseManifest, type MediaFile, type MediaManifest } from "../lib/media.ts";

function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      if (name.startsWith(".")) continue;
      const full = join(d, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (st.size > 0) out.push(full);
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
}

export function loadMediaManifest(mediaDir: string): MediaManifest {
  const onDisk = new Map<string, number>();
  for (const full of listFiles(mediaDir)) {
    onDisk.set(relative(mediaDir, full).split("\\").join("/"), statSync(full).size);
  }

  let manifest: MediaManifest = { files: [] };
  const manifestPath = join(mediaDir, "manifest.json");
  if (existsSync(manifestPath)) {
    try {
      manifest = parseManifest(JSON.parse(readFileSync(manifestPath, "utf8")));
    } catch {
      manifest = { files: [] };
    }
  }

  // Keep manifest entries that really exist (a half-written run must not produce 404s).
  const files: MediaFile[] = manifest.files
    .filter((f) => onDisk.has(f.path))
    .map((f) => ({ ...f, bytes: f.bytes ?? onDisk.get(f.path) }));
  const known = new Set(files.map((f) => f.path));

  // Discover contract files the manifest does not (yet) list.
  const candidates = new Set<string>(["aether-os-demo.gif"]);
  for (const stem of CONTRACT_STEMS) {
    for (const suffix of [".mp4", ".webm", ".jpg", "-poster.jpg", ".vtt"]) candidates.add(`${stem}${suffix}`);
  }
  for (const path of candidates) {
    if (known.has(path) || !onDisk.has(path)) continue;
    files.push({ path, kind: kindFromPath(path), bytes: onDisk.get(path) });
  }
  return { files };
}
