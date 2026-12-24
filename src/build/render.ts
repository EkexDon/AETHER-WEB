/** Build-time HTML fragments of the landing page, from `src/content/data.ts`. */

import {
  ASSISTANT,
  BOUNDARY,
  CHAPTERS,
  DAY_LENGTH,
  DETAILS,
  FILM_SIZE,
  FILMS,
  NOTE_FACTS,
  NOTE_FILE,
  PHONE_FILM_SIZE,
  PICTURES,
  PLACES,
  PROJECT_FACTS,
  QUESTIONS,
  TASK_LINES,
  VERSIONS,
  type FilmId,
  type Picture,
  type PictureId,
  type Row,
} from "../content/data.ts";
import { escapeHtml } from "../lib/format.ts";
import { shortcutKeys } from "../lib/shortcuts.ts";
import { versionHtml } from "./versions.ts";

export interface RenderContext {
  /** Public base path, always ending in "/". */
  base: string;
}

/** A picture of the app. */
export function picture(ctx: RenderContext, id: PictureId, alt: string, options: { sizes: string; eager?: boolean }): string {
  const { width, height, widths } = PICTURES[id] as Picture;
  const srcset = widths.map((w) => `${ctx.base}pictures/${id}-${w}.webp ${w}w`).join(", ");
  const loading = options.eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  return `<img src="${ctx.base}pictures/${id}-${widths[Math.min(1, widths.length - 1)]}.webp" srcset="${srcset}" sizes="${options.sizes}" width="${width}" height="${height}" alt="${escapeHtml(alt)}" ${loading} decoding="async">`;
}

const ICONS = {
  pause: '<path d="M5.5 3.5v9M10.5 3.5v9"/>',
  play: '<path d="M5 3.2v9.6l7.6-4.8z" fill="currentColor"/>',
  full: '<path d="M9.5 3H13v3.5M6.5 13H3V9.5"/>',
};
const icon = (name: keyof typeof ICONS): string =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true" data-icon="${name}">${ICONS[name]}</svg>`;

/**
 * A film of the app. The page brings its still picture; `src/ui/film.ts` adds
 * the film itself when it comes near, in the cut that fits the screen.
 */
export function film(ctx: RenderContext, id: FilmId, options: { sizes: string; caption?: string; eager?: boolean }): string {
  const still = (suffix: string, widths: readonly number[]) => widths.map((w) => `${ctx.base}films/${id}${suffix}-${w}.webp ${w}w`).join(", ");
  const loading = options.eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
  const day = id === "day";
  const bar = day
    ? `<ol class="chapters" aria-label="Scenes">${CHAPTERS.map((c, i) => {
        const end = CHAPTERS[i + 1]?.at ?? DAY_LENGTH;
        return `<li><button type="button" data-film-chapter="${c.at}" data-until="${end}"><span class="chapter-line" aria-hidden="true"><span></span></span>${escapeHtml(c.name)}</button></li>`;
      }).join("")}</ol>`
    : `<p>${escapeHtml(options.caption ?? "")}</p>`;
  return `<figure class="film${day ? " film-day" : ""}" data-film="${ctx.base}films/${id}"${day ? " data-loop" : ""}>
      ${day ? '<div class="film-stage">' : ""}<div class="film-frame">
        <picture>
          <source media="(max-width: 700px)" srcset="${still("-phone", PHONE_FILM_SIZE.widths)}" sizes="100vw" width="${PHONE_FILM_SIZE.width}" height="${PHONE_FILM_SIZE.height}">
          <img src="${ctx.base}films/${id}-960.webp" srcset="${still("", FILM_SIZE.widths)}" sizes="${options.sizes}" width="${FILM_SIZE.width}" height="${FILM_SIZE.height}" alt="${escapeHtml(FILMS[id])}" ${loading} decoding="async">
        </picture>
      </div>${day ? "</div>" : ""}
      <figcaption class="film-bar">
        ${bar}
        <span class="film-controls" hidden>
          <button type="button" data-film-toggle>${icon("pause")}${icon("play")}<span data-film-label>Pause</span></button>
          ${day ? `<button type="button" data-film-full>${icon("full")}<span>Full screen</span></button>` : ""}
        </span>
      </figcaption>
    </figure>`;
}

/** One key cap group, written for macOS; the browser rewrites it for other systems. */
export function kbd(shortcut: string): string {
  const keys = shortcutKeys(shortcut, true);
  return `<kbd class="keys" data-shortcut="${escapeHtml(shortcut)}">${keys.map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join("")}</kbd>`;
}

export const rows = (items: Row[], className = "rows"): string =>
  `<dl class="${className}">${items.map((r) => `<div><dt>${escapeHtml(r.term)}</dt><dd>${escapeHtml(r.text)}</dd></div>`).join("")}</dl>`;

function places(ctx: RenderContext): string {
  const list = PLACES.map(
    (p, i) => `<li${i === 0 ? ' class="is-open"' : ""}>
          <button type="button" data-place="${i}" aria-expanded="${i === 0}" aria-controls="place-${i}"><span>${escapeHtml(p.name)}</span>${kbd(p.shortcut)}</button>
          <div class="place" id="place-${i}"><p>${escapeHtml(p.text)}</p><div class="place-picture">${picture(ctx, p.picture, p.alt, { sizes: "(min-width: 1440px) 1000px, (min-width: 900px) 68vw, calc(100vw - 40px)" })}</div></div>
        </li>`,
  ).join("");
  return `<ol class="places" data-places>${list}</ol>`;
}

function versions(): string {
  const last = VERSIONS.length - 1;
  const states = VERSIONS.map(
    (v, i) => `<div class="version" data-version="${i}" data-note="${escapeHtml(v.note)}"${i === last ? "" : " hidden"}>${versionHtml(VERSIONS[i - 1]?.paragraphs ?? null, v.paragraphs)}</div>`,
  ).join("");
  return `<div class="versions" data-versions>
      <div class="version-text">${states}</div>
      <div class="version-control">
        <label for="version-slider">Version <output data-version-number>${last + 1}</output> of ${last + 1}: <span data-version-note>${escapeHtml(VERSIONS[last]?.note ?? "")}</span></label>
        <input id="version-slider" type="range" min="0" max="${last}" value="${last}" step="1" list="version-stops">
        <datalist id="version-stops">${VERSIONS.map((_, i) => `<option value="${i}"></option>`).join("")}</datalist>
      </div>
    </div>`;
}

function taskLine(): string {
  return `<form class="task-line" data-task-line>
      <label for="task-text">Try it: write a task</label>
      <input id="task-text" type="text" value="${escapeHtml(TASK_LINES[0] ?? "")}" autocomplete="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="done">
      <dl class="task-result" aria-live="polite">
        <div><dt>Task</dt><dd data-task-title>Hand in exercise 5 18:00</dd></div>
        <div><dt>Due</dt><dd data-task-due>Friday</dd></div>
        <div><dt>Priority</dt><dd data-task-priority>None</dd></div>
      </dl>
      <p class="task-examples"><span>Or one of these:</span> ${TASK_LINES.slice(1)
        .map((line) => `<button type="button" data-task-example>${escapeHtml(line)}</button>`)
        .join(" ")}</p>
    </form>`;
}

/** Fragments for the page templates, by name. */
export function renderFragments(ctx: RenderContext): Record<string, string> {
  const wide = "(min-width: 1440px) 1360px, calc(100vw - 48px)";
  const part = "(min-width: 1440px) 900px, (min-width: 900px) 64vw, calc(100vw - 48px)";
  return {
    "film-day": film(ctx, "day", { sizes: "100vw", eager: true }),
    side: picture(ctx, "hero", "Notes about shortest paths on the left and the matching Python file on the right", { sizes: wide }),
    "film-note": film(ctx, "note", { sizes: wide, caption: "A formula appears where you type it. The slash key brings everything else." }),
    "note-file": `<pre class="file"><code>${escapeHtml(NOTE_FILE)}</code></pre>`,
    "note-facts": rows(NOTE_FACTS),
    "film-code": film(ctx, "code-dark", { sizes: wide, caption: "Change the city, press Run, read the answer." }),
    "film-project": film(ctx, "project-dark", { sizes: part, caption: "The page of a project. Issues and pull requests come from GitHub’s command line tool." }),
    "project-facts": rows(PROJECT_FACTS),
    "task-line": taskLine(),
    "film-planner": film(ctx, "planner", { sizes: part, caption: "Tasks from boards and checkboxes from notes stand in one list, next to the calendar." }),
    "film-agent": film(ctx, "agent", { sizes: part, caption: "It adds the flashcards right away. Before the command, it waits." }),
    assistant: rows(ASSISTANT),
    "film-study": film(ctx, "study-light", { sizes: part, caption: "The time on each button says when the card comes back." }),
    versions: versions(),
    places: places(ctx),
    boundary: rows(BOUNDARY),
    details: rows(DETAILS, "details"),
    questions: QUESTIONS.map((q) => `<details class="question"><summary>${escapeHtml(q.question)}</summary><p>${escapeHtml(q.answer)}</p></details>`).join(""),
  };
}
