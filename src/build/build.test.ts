import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SCREENS, TOUR } from "../content/data.ts";
import { MediaLibrary, parseManifest } from "../lib/media.ts";
import { STATS } from "../lib/site.ts";
import { loadMediaManifest } from "./load-media.ts";
import { parseChangelog, renderInline, renderMarkdown, slugify } from "./markdown.ts";
import { kbd, prose, renderFragments, renderHeroMedia, renderTour, renderTrailer } from "./render.ts";
import { normalizeBase, pageKey, renderTemplate } from "./template.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

describe("markdown", () => {
  it("renders the inline subset and escapes everything else", () => {
    expect(renderInline("**Bold** and *it* and `a<b>` [x](https://e.test/?a=1&b=2)")).toBe(
      '<strong>Bold</strong> and <em>it</em> and <code>a&lt;b&gt;</code> <a href="https://e.test/?a=1&amp;b=2">x</a>',
    );
    expect(renderInline("<script>alert(1)</script>")).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(renderInline("[bad](javascript:alert(1))")).not.toContain("href");
  });

  it("renders headings, paragraphs and wrapped list items", () => {
    const html = renderMarkdown("### Design\n\n- One item that\n  wraps\n- Two\n\nA para\ngraph.");
    expect(html).toBe('<h3 id="design">Design</h3>\n<ul><li>One item that wraps</li><li>Two</li></ul>\n<p>A para graph.</p>');
  });

  it("splits a changelog into non-empty versions", () => {
    const sections = parseChangelog("# Changelog\n\nIntro.\n\n## Unreleased\n\n## 0.2.0 — 2026-09-23\n\n### Fixed\n\n- A bug.\n");
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ title: "0.2.0 — 2026-09-23", id: "v0-2-0" });
    expect(slugify("What's `new`?")).toBe("what-s-new");
  });

  it("renders the real changelog copy", () => {
    const sections = parseChangelog(readFileSync(join(root, "content", "CHANGELOG.md"), "utf8"));
    expect(sections[0]?.id).toBe("v0-2-0");
    expect(sections[0]?.html).toContain("<h3");
  });
});

describe("template", () => {
  const ctx = {
    base: "/AETHER-WEB/",
    siteUrl: "https://ekexdon.github.io/AETHER-WEB/",
    pagePath: "download/",
    version: "0.2.0",
    fragments: { hello: "<b>hi</b>" },
    partials: { a: "[{{base}}<!--@include:b-->]", b: "{{version}}" },
  };

  it("fills includes, fragments and tokens", () => {
    const out = renderTemplate('<!--@include:a--> <!--@fragment:hello--> {{page_url}} <a{{active:download}}></a><a{{active:changelog}}></a>', ctx);
    expect(out).toBe('[/AETHER-WEB/0.2.0] <b>hi</b> https://ekexdon.github.io/AETHER-WEB/download/ <a aria-current="page"></a><a></a>');
  });

  it("fails loudly on unknown names", () => {
    expect(() => renderTemplate("<!--@include:nope-->", ctx)).toThrow(/nope/);
    expect(() => renderTemplate("<!--@fragment:nope-->", ctx)).toThrow(/nope/);
  });

  it("normalises bases", () => {
    expect(normalizeBase(undefined)).toBe("/");
    expect(normalizeBase("AETHER-WEB")).toBe("/AETHER-WEB/");
    expect(normalizeBase("/AETHER-WEB/")).toBe("/AETHER-WEB/");
    expect(pageKey("")).toBe("home");
    expect(pageKey("changelog/")).toBe("changelog");
  });
});

describe("render", () => {
  const empty = { base: "/b/", media: new MediaLibrary(null) };
  const full = {
    base: "/b/",
    media: new MediaLibrary(
      parseManifest({
        files: [
          { path: "hero-loop.mp4", width: 1600, height: 1000 },
          { path: "hero-loop-poster.jpg", width: 1600, height: 1000 },
          { path: "trailer.mp4", width: 1920, height: 1200, duration_s: 85.77, bytes: 9_039_591 },
          { path: "trailer-poster.jpg", width: 1920, height: 1200 },
          { path: "aether-os-demo.gif", bytes: 1_887_602 },
          { path: "clips/launcher.mp4", width: 1280, height: 800 },
          { path: "clips/launcher.jpg", width: 1280, height: 800 },
        ],
      }),
    ),
  };

  it("uses screenshots and no video while media is missing", () => {
    const hero = renderHeroMedia(empty);
    expect(hero).toContain(`/b/screens/${SCREENS.hero.id}.webp`);
    expect(hero).toContain('fetchpriority="high"');
    expect(hero).not.toContain("<video");
    expect(renderTrailer(empty)).toBe("");
    expect(renderTour(empty)).not.toContain("<video");
  });

  it("wires videos lazily with posters and exact frames once media exists", () => {
    const hero = renderHeroMedia(full);
    expect(hero).toContain('data-mp4="/b/media/hero-loop.mp4"');
    expect(hero).toContain('src="/b/media/hero-loop-poster.jpg"');
    expect(hero).toContain("aspect-ratio: 1600 / 1000");
    expect(hero).toContain('preload="none"');
    expect(hero).not.toMatch(/<source|\sautoplay[\s>]/);

    const trailer = renderTrailer(full);
    expect(trailer).toContain("The whole app in 1:26.");
    expect(trailer).toContain('data-poster="/b/media/trailer-poster.jpg"');
    expect(trailer).toContain("Trailer (MP4, 9.0 MB)");
    expect(trailer).toContain("Demo GIF (1.9 MB)");

    const tour = renderTour(full);
    expect(tour).toContain('data-clip="launcher" data-has-video="true"');
    expect(tour).toContain('data-clip="editor" data-has-video="false"');
    expect(tour.match(/role="tab"/g)).toHaveLength(TOUR.length);
  });

  it("renders key caps and prose tokens", () => {
    expect(kbd("mod+shift+k")).toBe('<kbd class="keys" data-shortcut="mod+shift+k"><kbd>⇧</kbd><kbd>⌘</kbd><kbd>K</kbd></kbd>');
    expect(prose("Press {mod+k} or type `>` & go")).toContain("<code>&gt;</code> &amp; go");
  });

  it("covers every fragment the pages use", () => {
    const fragments = { ...renderFragments(empty), "changelog-toc": "", changelog: "" };
    const partials = Object.fromEntries(readdirSync(join(root, "partials")).map((f) => [f.replace(/\.html$/, ""), readFileSync(join(root, "partials", f), "utf8")]));
    for (const page of ["index.html", "download/index.html", "changelog/index.html", "404.html"]) {
      const html = renderTemplate(readFileSync(join(root, page), "utf8"), { base: "/b/", siteUrl: "https://x.test/b/", pagePath: "", version: "0.2.0", fragments, partials });
      expect(html, page).not.toMatch(/\{\{|@include|@fragment/);
      // Every internal link carries the base; no stray root-relative page links.
      expect(html, page).not.toMatch(/href="\/(download|changelog)\//);
    }
  });

  it("keeps the published numbers in sync with site.ts", () => {
    const html = readFileSync(join(root, "index.html"), "utf8");
    expect(html).toContain(`<dd>${STATS.workspaces}</dd>`);
    expect(html).toContain(`<dd>${STATS.backendCommands}</dd>`);
    expect(html).toContain(`<dd>${STATS.rustTests}</dd>`);
    expect(html).toContain(`<dd>${STATS.frontendTests.toLocaleString("en-US")}</dd>`);
    expect(html).toContain(`frontend tests across ${STATS.frontendTestFiles} files`);
  });
});

describe("loadMediaManifest", () => {
  const dir = () => {
    const d = mkdtempSync(join(tmpdir(), "aether-media-"));
    mkdirSync(join(d, "clips"));
    return d;
  };

  it("keeps only manifest entries whose files exist", () => {
    const d = dir();
    writeFileSync(join(d, "trailer.mp4"), "x");
    writeFileSync(join(d, "manifest.json"), JSON.stringify({ files: [{ path: "trailer.mp4", width: 10, height: 5 }, { path: "trailer.webm" }] }));
    const m = loadMediaManifest(d);
    expect(m.files).toEqual([{ path: "trailer.mp4", kind: "video", width: 10, height: 5, bytes: 1 }]);
  });

  it("discovers contract files before the manifest is written", () => {
    const d = dir();
    writeFileSync(join(d, "clips", "graph.webm"), "abc");
    writeFileSync(join(d, "clips", "graph.jpg"), "ab");
    writeFileSync(join(d, "random.mp4"), "x");
    const paths = loadMediaManifest(d).files.map((f) => f.path).sort();
    expect(paths).toEqual(["clips/graph.jpg", "clips/graph.webm"]);
  });

  it("handles a missing folder and a broken manifest", () => {
    expect(loadMediaManifest(join(tmpdir(), "does-not-exist-aether")).files).toEqual([]);
    const d = dir();
    writeFileSync(join(d, "manifest.json"), "{oops");
    expect(loadMediaManifest(d).files).toEqual([]);
  });
});
