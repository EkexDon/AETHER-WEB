/**
 * The site launcher: ⌘K / Ctrl+K opens a small command palette for this
 * website, the way ⌘K works in the app. Native <dialog> for focus handling
 * and Escape; combobox + listbox semantics for screen readers.
 */

import { rankItems, type PaletteItem } from "../lib/palette.ts";
import { docsUrl } from "../lib/site.ts";
import { BASE } from "./env.ts";
import { toggleTheme } from "./theme.ts";

function items(extra: PaletteItem[]): PaletteItem[] {
  const onHome = document.body.classList.contains("page-home");
  const home = (hash: string) => (onHome ? hash : `${BASE}${hash}`);
  const list: PaletteItem[] = [
    { id: "download", group: "Pages", title: "Download", hint: "all platforms", keywords: ["install", "get", "dmg", "exe", "appimage"], href: `${BASE}download/` },
    { id: "first-launch", group: "Pages", title: "Opening it the first time (macOS, Windows)", keywords: ["gatekeeper", "smartscreen", "open anyway", "xattr", "damaged"], href: `${BASE}download/#first-launch` },
    { id: "source", group: "Pages", title: "Build from source", keywords: ["git", "clone", "rust", "compile", "tauri"], href: `${BASE}download/#source` },
    { id: "ollama", group: "Pages", title: "Set up local AI with Ollama", keywords: ["model", "llama", "qwen", "embedding"], href: `${BASE}download/#ollama` },
    { id: "verify", group: "Pages", title: "Verify the download", keywords: ["checksum", "sha256", "sha256sums", "hash", "integrity"], href: `${BASE}download/#verify` },
    { id: "uninstall", group: "Pages", title: "Update or uninstall", keywords: ["remove", "delete", "upgrade", "update", "app data"], href: `${BASE}download/#uninstall` },
    { id: "requirements", group: "Pages", title: "System requirements", keywords: ["macos", "windows", "linux", "webview2", "glibc"], href: `${BASE}download/#requirements` },
    { id: "changelog", group: "Pages", title: "Changelog", hint: "what's new", keywords: ["release notes", "version", "0.2.0"], href: `${BASE}changelog/` },
    { id: "trailer", group: "Sections", title: "Watch the trailer", keywords: ["video", "demo", "tour"], href: home("#trailer") },
    { id: "inside", group: "Sections", title: "What's inside", keywords: ["features", "workspaces", "launcher", "editor", "graph"], href: home("#inside") },
    { id: "local", group: "Sections", title: "Local-first and privacy", keywords: ["data", "telemetry", "offline", "files"], href: home("#local-first") },
    { id: "keyboard", group: "Sections", title: "Keyboard shortcuts", keywords: ["keys", "hotkeys", "cmd"], href: home("#keyboard") },
    { id: "ai", group: "Sections", title: "The AI agent", keywords: ["ollama", "openrouter", "approval", "llm"], href: home("#ai") },
    { id: "plugins", group: "Sections", title: "Plugins and sync", keywords: ["sandbox", "encryption", "backup", "worker"], href: home("#plugins") },
    { id: "theme", group: "Actions", title: "Toggle light / dark theme", keywords: ["dark mode", "light mode", "appearance"], shortcut: "mod+shift+l", run: toggleTheme },
    { id: "github", group: "Links", title: "Source on GitHub", keywords: ["repository", "code"], href: "https://github.com/EkexDon/AETHER-OS" },
    { id: "releases", group: "Links", title: "Releases on GitHub", keywords: ["assets", "installers"], href: "https://github.com/EkexDon/AETHER-OS/releases" },
    { id: "tutorial", group: "Links", title: "The complete tutorial", keywords: ["docs", "guide", "how to"], href: docsUrl("docs/TUTORIAL.md") },
  ];
  const hasTrailer = Boolean(document.getElementById("trailer"));
  return [...extra, ...list.filter((i) => i.id !== "trailer" || hasTrailer || !onHome)];
}

function highlight(text: string, query: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  const q = query.trim().toLowerCase();
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) {
    frag.append(text);
    return frag;
  }
  const mark = document.createElement("mark");
  mark.textContent = text.slice(i, i + q.length);
  frag.append(text.slice(0, i), mark, text.slice(i + q.length));
  return frag;
}

export interface PaletteHandle {
  open: () => void;
  setExtraItems: (items: PaletteItem[]) => void;
}

export function initPalette(): PaletteHandle | null {
  const dialog = document.querySelector<HTMLDialogElement>("[data-palette]");
  const input = dialog?.querySelector<HTMLInputElement>("[data-palette-input]");
  const listEl = dialog?.querySelector<HTMLUListElement>("[data-palette-list]");
  const empty = dialog?.querySelector<HTMLElement>("[data-palette-empty]");
  if (!dialog || !input || !listEl || !empty || typeof dialog.showModal !== "function") return null;

  let extra: PaletteItem[] = [];
  let results: PaletteItem[] = [];
  let active = 0;
  let opener: HTMLElement | null = null;

  const render = () => {
    results = rankItems(items(extra), input.value);
    listEl.replaceChildren();
    empty.hidden = results.length > 0;
    let group = "";
    const searching = input.value.trim().length > 0;
    results.forEach((item, index) => {
      if (!searching && item.group !== group) {
        group = item.group;
        const label = document.createElement("li");
        label.className = "palette-group";
        label.setAttribute("role", "presentation");
        label.textContent = group;
        listEl.append(label);
      }
      const li = document.createElement("li");
      li.className = "palette-item";
      li.id = `palette-opt-${item.id}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(index === active));
      li.dataset.index = String(index);
      const title = document.createElement("span");
      title.append(highlight(item.title, input.value));
      li.append(title);
      const hintText = searching ? item.group : item.hint;
      if (hintText) {
        const hint = document.createElement("span");
        hint.className = "palette-item-hint";
        hint.textContent = hintText;
        li.append(hint);
      }
      listEl.append(li);
    });
    const current = results[active];
    if (current) input.setAttribute("aria-activedescendant", `palette-opt-${current.id}`);
    else input.removeAttribute("aria-activedescendant");
  };

  const move = (delta: number) => {
    if (!results.length) return;
    active = (active + delta + results.length) % results.length;
    render();
    listEl.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  };

  const run = (item: PaletteItem | undefined) => {
    if (!item) return;
    dialog.close();
    if (item.run) item.run();
    else if (item.href) {
      if (/^https?:/.test(item.href)) window.open(item.href, "_blank", "noopener");
      else window.location.href = item.href;
    }
  };

  const open = () => {
    if (dialog.open) return;
    opener = document.activeElement as HTMLElement | null;
    input.value = "";
    active = 0;
    render();
    dialog.showModal();
    input.focus();
  };

  input.addEventListener("input", () => {
    active = 0;
    render();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      run(results[active]);
    }
  });
  listEl.addEventListener("click", (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>(".palette-item");
    if (li) run(results[Number(li.dataset.index)]);
  });
  listEl.addEventListener("pointermove", (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>(".palette-item");
    const index = li ? Number(li.dataset.index) : -1;
    if (index >= 0 && index !== active) {
      active = index;
      for (const el of listEl.querySelectorAll(".palette-item")) el.setAttribute("aria-selected", String(el === li));
      input.setAttribute("aria-activedescendant", li?.id ?? "");
    }
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close(); // backdrop
  });
  dialog.addEventListener("close", () => opener?.focus?.({ preventScroll: true }));

  for (const btn of document.querySelectorAll<HTMLElement>("[data-palette-open]")) btn.addEventListener("click", open);

  return {
    open,
    setExtraItems: (next) => {
      extra = next;
      if (dialog.open) render();
    },
  };
}
