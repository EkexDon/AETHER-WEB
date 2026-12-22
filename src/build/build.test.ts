import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DAY, EVENING, PICTURES, PLACES } from "../content/data.ts";
import { APP_VERSION } from "../lib/site.ts";
import { parseChangelog, renderInline, renderMarkdown, slugify } from "./markdown.ts";
import { kbd, renderFragments } from "./render.ts";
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
    expect(sections[0]?.id).toBe(`v${APP_VERSION.replaceAll(".", "-")}`);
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
  const fragments = renderFragments({ base: "/b/" });
  const files = ["index.html", "download/index.html", "changelog/index.html", "404.html"];
  const partials = Object.fromEntries(readdirSync(join(root, "partials")).map((f) => [f.replace(/\.html$/, ""), readFileSync(join(root, "partials", f), "utf8")]));
  const pages = files.map((file) => {
    const html = readFileSync(join(root, file), "utf8");
    const context = { base: "/b/", siteUrl: "https://x.test/b/", pagePath: "", version: APP_VERSION, fragments: { ...fragments, "changelog-toc": "", changelog: "" }, partials };
    return [file, renderTemplate(html, context)] as const;
  });

  it("has a file for every width of every picture", () => {
    for (const [id, picture] of Object.entries(PICTURES)) {
      for (const width of picture.widths) expect(existsSync(join(root, "public", "pictures", `${id}-${width}.webp`)), `${id}-${width}`).toBe(true);
    }
  });

  it("shows every hour with a described picture, in order", () => {
    const hours = [...DAY, ...EVENING];
    expect(hours.map((h) => h.time)).toEqual(hours.map((h) => h.time).sort());
    for (const hour of hours) {
      const html = `${fragments.day}${fragments.evening}`;
      expect(html).toContain(`<time datetime="${hour.time}">`);
      expect(hour.alt.length).toBeGreaterThan(30);
    }
    expect(fragments.day).toContain('media="(max-width: 700px)"');
    expect(fragments.hero).toContain('fetchpriority="high"');
    expect(fragments.places?.match(/<th scope="row">/g)).toHaveLength(PLACES.length);
  });

  it("renders key caps", () => {
    expect(kbd("mod+1")).toBe('<kbd class="keys" data-shortcut="mod+1"><kbd>⌘</kbd><kbd>1</kbd></kbd>');
  });

  it("fills every page and keeps the base in links", () => {
    for (const [file, html] of pages) {
      expect(html, file).not.toMatch(/\{\{|@include|@fragment/);
      expect(html, file).not.toMatch(/(href|src)="\/(download|changelog|pictures)\//);
    }
  });

  it("speaks plainly", () => {
    const slogans = /revolution|seamless|unleash|supercharge|next[- ]level|game[- ]chang|effortless|empower|cutting[- ]edge|blazing/i;
    for (const [file, html] of pages) {
      const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
      expect(text.match(slogans)?.[0], file).toBeUndefined();
      expect(text.match(/\p{Emoji_Presentation}/u)?.[0], file).toBeUndefined();
    }
  });
});
