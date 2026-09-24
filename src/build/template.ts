/**
 * Tiny page templating, applied by the Vite plugin in dev and build:
 *
 *   <!--@include:nav-->      partials/nav.html (partials may use tokens too)
 *   <!--@fragment:tour-->    a fragment from render.ts
 *   {{base}}                 public base path ("/" or "/AETHER-WEB/")
 *   {{site_url}}             absolute site URL with trailing slash
 *   {{page_url}}             absolute URL of the page being rendered
 *   {{version}}              version the copy describes
 *   {{docs}}                 GitHub URL of the app repository's files at DOCS_REF, with trailing slash
 *   {{active:<page>}}        ' aria-current="page"' on the current page's nav link
 *
 * The plugin runs after Vite's own HTML processing, so every URL written
 * here must already carry the base (fragments use `ctx.base` as well).
 */

import { docsUrl } from "../lib/site.ts";

export interface TemplateContext {
  base: string;
  siteUrl: string;
  /** Page path relative to the base, e.g. "" or "download/". */
  pagePath: string;
  version: string;
  /** Prefix for documentation links; defaults to the repository at DOCS_REF. */
  docs?: string;
  fragments: Record<string, string>;
  partials: Record<string, string>;
}

export function normalizeBase(base: string | undefined): string {
  let b = (base ?? "/").trim() || "/";
  if (!b.startsWith("/") && !/^https?:\/\//.test(b)) b = `/${b}`;
  if (!b.endsWith("/")) b = `${b}/`;
  return b;
}

export function normalizeSiteUrl(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}

/** Page key for {{active:…}} ("home", "download", "changelog"). */
export function pageKey(pagePath: string): string {
  const first = pagePath.replace(/^\/+/, "").split("/")[0] ?? "";
  return first || "home";
}

export function renderTemplate(html: string, ctx: TemplateContext): string {
  let out = html;
  // Includes first (twice, so a partial may include another one).
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(/<!--\s*@include:([a-z0-9-]+)\s*-->/g, (_m, name: string) => {
      const partial = ctx.partials[name];
      if (partial === undefined) throw new Error(`Unknown partial "${name}"`);
      return partial;
    });
  }
  out = out.replace(/<!--\s*@fragment:([a-z0-9:-]+)\s*-->/g, (_m, name: string) => {
    const fragment = ctx.fragments[name];
    if (fragment === undefined) throw new Error(`Unknown fragment "${name}"`);
    return fragment;
  });
  const key = pageKey(ctx.pagePath);
  out = out.replace(/\{\{active:([a-z]+)\}\}/g, (_m, name: string) => (name === key ? ' aria-current="page"' : ""));
  return out
    .replace(/\{\{base\}\}/g, ctx.base)
    .replace(/\{\{site_url\}\}/g, ctx.siteUrl)
    .replace(/\{\{page_url\}\}/g, `${ctx.siteUrl}${ctx.pagePath}`)
    .replace(/\{\{version\}\}/g, ctx.version)
    .replace(/\{\{docs\}\}/g, ctx.docs ?? docsUrl(""));
}
