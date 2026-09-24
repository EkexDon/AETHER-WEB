/**
 * A deliberately small Markdown renderer for the changelog (Keep a
 * Changelog style): headings, paragraphs, bullet lists with wrapped lines,
 * **bold**, *italic*, `code` and [links](url). Everything else is escaped
 * text, so nothing in the file can inject markup.
 */

import { escapeHtml } from "../lib/format.ts";

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_[\]()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function safeHref(url: string): string | null {
  const u = url.trim();
  if (/^(https?:|mailto:|#|\/|\.\/|\.\.\/)/i.test(u)) return u;
  if (/^[a-z0-9._/-]+$/i.test(u)) return u;
  return null;
}

export function renderInline(text: string): string {
  // Split out code spans first so their content stays literal.
  const parts = text.split(/(`[^`]+`)/g);
  return parts
    .map((part) => {
      if (/^`[^`]+`$/.test(part)) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      let html = escapeHtml(part);
      html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, href: string) => {
        const safe = safeHref(href.replace(/&amp;/g, "&"));
        return safe ? `<a href="${escapeHtml(safe)}">${label}</a>` : label;
      });
      html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      html = html.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>");
      return html;
    })
    .join("");
}

export interface ChangelogSection {
  title: string;
  id: string;
  html: string;
}

/** Render Markdown to HTML. `headingOffset` shifts heading levels (## → h2 by default). */
export function renderMarkdown(md: string, headingOffset = 0): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let paragraph: string[] = [];
  let list: string[] | null = null;
  let item: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length) out.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  const flushItem = () => {
    if (item && list) list.push(`<li>${renderInline(item.join(" "))}</li>`);
    item = null;
  };
  const flushList = () => {
    flushItem();
    if (list) out.push(`<ul>${list.join("")}</ul>`);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = Math.min(6, (heading[1] ?? "#").length + headingOffset);
      const text = heading[2] ?? "";
      out.push(`<h${level} id="${slugify(text)}">${renderInline(text)}</h${level}>`);
    } else if (bullet) {
      flushParagraph();
      flushItem();
      list ??= [];
      item = [bullet[1] ?? ""];
    } else if (!line.trim()) {
      flushParagraph();
      flushList();
    } else if (item && /^\s+/.test(raw)) {
      item.push(line.trim());
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
  return out.join("\n");
}

/**
 * Split a changelog into its `## ` sections (skipping the preamble and
 * empty sections such as an empty "Unreleased").
 */
export function parseChangelog(md: string): ChangelogSection[] {
  const sections: ChangelogSection[] = [];
  const chunks = md.replace(/\r\n?/g, "\n").split(/^## /m).slice(1);
  for (const chunk of chunks) {
    const newline = chunk.indexOf("\n");
    const title = (newline === -1 ? chunk : chunk.slice(0, newline)).trim();
    const body = newline === -1 ? "" : chunk.slice(newline + 1).trim();
    if (!body) continue;
    const version = /^\[?v?(\d+\.\d+\.\d+[^\]\s]*)/.exec(title)?.[1];
    sections.push({ title, id: version ? `v${slugify(version)}` : slugify(title), html: renderMarkdown(body) });
  }
  return sections;
}
