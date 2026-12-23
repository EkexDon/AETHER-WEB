/// <reference types="vitest/config" />
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { parseChangelog } from "./src/build/markdown.ts";
import { renderFragments } from "./src/build/render.ts";
import { normalizeBase, normalizeSiteUrl, renderTemplate } from "./src/build/template.ts";
import { escapeHtml, formatDate } from "./src/lib/format.ts";
import { APP_VERSION, DOCS_REF } from "./src/lib/site.ts";

const root = dirname(fileURLToPath(import.meta.url));

/**
 * SITE_BASE — public path the site is served from ("/" for a custom domain,
 * "/AETHER-WEB/" for a GitHub Pages project site).
 * SITE_URL  — absolute URL of that base, used for canonical links, Open
 * Graph images and the sitemap. Defaults to the GitHub Pages URL.
 * DOCS_REF  — git ref of the AETHER-OS repository the documentation links
 * point at (default "main"), see src/lib/site.ts.
 */
const base = normalizeBase(process.env.SITE_BASE);
const siteUrl = normalizeSiteUrl(process.env.SITE_URL ?? `https://ekexdon.github.io${base}`);

const PAGES = { main: "index.html", download: "download/index.html", changelog: "changelog/index.html", notFound: "404.html" } as const;

function readPartials(): Record<string, string> {
  const dir = join(root, "partials");
  const out: Record<string, string> = {};
  for (const file of readdirSync(dir)) {
    if (file.endsWith(".html")) out[file.replace(/\.html$/, "")] = readFileSync(join(dir, file), "utf8");
  }
  return out;
}

function changelogFragments(): Record<string, string> {
  const path = join(root, "content", "CHANGELOG.md");
  if (!existsSync(path)) return { "changelog-toc": "", changelog: "<p>No changelog yet.</p>" };
  const sections = parseChangelog(readFileSync(path, "utf8"));
  // "0.4.0 — 2026-12-22" → the version as heading, the day in words below it.
  const parts = sections.map((s) => {
    const [version = s.title, day] = s.title.split(" — ");
    return { ...s, version, day: day ? formatDate(`${day}T12:00:00Z`) : "" };
  });
  const toc = parts.map((s) => `<li><a href="#${s.id}">${escapeHtml(s.version)}</a></li>`).join("");
  const body = parts
    .map((s) => `<section class="release-notes" aria-labelledby="${s.id}"><h2 id="${s.id}">${escapeHtml(s.version)}</h2><p class="release-day">${escapeHtml(s.day)}</p>${s.html}</section>`)
    .join("\n");
  return { "changelog-toc": `<ol class="toc-list">${toc}</ol>`, changelog: body };
}

/** "/download/index.html" → "download/". */
function pagePathFromUrl(path: string): string {
  const clean = path.replace(/^\/+/, "").replace(/index\.html$/, "");
  return clean === "" || clean.endsWith("/") || clean.endsWith(".html") ? clean : `${clean}/`;
}

function aetherPages(): Plugin {
  return {
    name: "aether-pages",
    configureServer(server) {
      const watched = [join(root, "partials"), join(root, "content"), join(root, "src", "content")];
      server.watcher.add(watched);
      const reload = (file: string) => {
        if (watched.some((w) => file.startsWith(w))) server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("add", reload);
      server.watcher.on("change", reload);
      server.watcher.on("unlink", reload);
    },
    configurePreviewServer(server) {
      // Behave like GitHub Pages in `npm run preview`: unknown paths get 404.html with status 404.
      return () => {
        server.middlewares.use((req, res, next) => {
          const dist = resolve(server.config.root, server.config.build.outDir);
          const page = join(dist, "404.html");
          if ((req.method !== "GET" && req.method !== "HEAD") || !existsSync(page)) return next();
          // Vite strips the base from req.url before this runs; originalUrl keeps it.
          const url = (req as typeof req & { originalUrl?: string }).originalUrl ?? req.url ?? "/";
          const path = decodeURIComponent(new URL(url, "http://x").pathname);
          const rel = path.startsWith(base) ? path.slice(base.length) : null;
          if (rel && !rel.endsWith("/") && existsSync(join(dist, rel, "index.html"))) {
            res.statusCode = 301; // like GitHub Pages: /download → /download/
            res.setHeader("Location", `${path}/`);
            return res.end();
          }
          if (rel !== null && (existsSync(join(dist, rel, "index.html")) || (rel !== "" && existsSync(join(dist, rel))))) return next();
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(req.method === "HEAD" ? undefined : readFileSync(page));
        });
      };
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const pagePath = pagePathFromUrl(ctx.path);
        const fragments = { ...renderFragments({ base }), ...changelogFragments() };
        let out = renderTemplate(html, { base, siteUrl, pagePath, version: APP_VERSION, fragments, partials: readPartials() });

        // Preload the one font file every page needs above the fold.
        if (ctx.bundle) {
          const font = Object.values(ctx.bundle).find((chunk) => chunk.type === "asset" && /inter-latin-opsz-normal.*\.woff2$/.test(chunk.fileName));
          if (font) {
            out = out.replace("</title>", `</title>\n    <link rel="preload" href="${base}${font.fileName}" as="font" type="font/woff2" crossorigin>`);
          }
        }
        return out;
      },
    },
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10);
      const urls = ["", "download/", "changelog/"]
        .map((p) => `  <url><loc>${siteUrl}${p}</loc><lastmod>${today}</lastmod></url>`)
        .join("\n");
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n` });
    },
  };
}

export default defineConfig({
  base,
  // A multi-page site: unknown paths are 404s (GitHub Pages serves 404.html), not index.html.
  appType: "mpa",
  plugins: [aetherPages()],
  define: {
    __DOCS_REF__: JSON.stringify(DOCS_REF),
  },
  resolve: {
    alias: {
      "@fonts": resolve(root, "node_modules/@fontsource-variable"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5180,
    watch: { ignored: ["**/dist/**"] },
  },
  preview: { host: "127.0.0.1", port: 4180 },
  build: {
    target: "es2022",
    cssCodeSplit: true,
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: Object.fromEntries(Object.entries(PAGES).map(([name, file]) => [name, resolve(root, file)])),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
