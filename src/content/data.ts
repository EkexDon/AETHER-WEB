/**
 * Copy and structured content for the pages. In prose, `code` becomes
 * <code> and {mod+k} becomes a key cap in the visitor's notation. Every sentence describes
 * AETHER-OS v0.2.0 as it is in the repository (README, docs/TUTORIAL.md,
 * docs/features/*.md, CHANGELOG.md) — no roadmap items, no invented numbers.
 */

/** Screenshots from the app's tutorial (docs/tutorial/images), converted by `npm run assets`. */
export interface Screen {
  /** Base name in docs/tutorial/images without extension. */
  id: string;
  alt: string;
}

export const SCREENS = {
  hero: { id: "00-hero", alt: "AETHER-OS showing the knowledge graph, the grouped navigation rail and the AI agent answering from the vault" },
  homeLight: { id: "02-home-light", alt: "The Home workspace in the light theme" },
  home: { id: "03-home", alt: "Home with today's note, schedule, due tasks, focus stats and pins" },
  editor: { id: "04-editor", alt: "The Markdown note editor with a note open in a tab" },
  launcher: { id: "06-launcher", alt: "The launcher listing commands and notes for the query 'sync'" },
  search: { id: "07-search", alt: "Universal Search with grouped results and a preview pane" },
  graph: { id: "08-graph", alt: "The force-directed knowledge graph of the demo vault" },
  history: { id: "11-history", alt: "Note history with versions and a side-by-side diff" },
  ide: { id: "13-ide", alt: "The IDE with the file tree, Monaco editor and source control" },
  terminal: { id: "15-terminal", alt: "The multi-tab terminal" },
  noteTasks: { id: "18-note-tasks", alt: "Note Tasks: checkbox tasks from every note on a board" },
  plugins: { id: "22-plugins", alt: "The Plugins workspace with the bundled plugins and their permissions" },
  sync: { id: "23-sync", alt: "Sync & Backup with two devices, a conflict and encrypted backups" },
  agentChat: { id: "24-agent-chat", alt: "The AI agent answering a question from the notes" },
  agentApproval: { id: "25-agent-approval", alt: "The approval dialog for an agent action, with a preview and warnings" },
  shortcuts: { id: "31-settings-shortcuts", alt: "Settings, Shortcuts: every command with its key binding" },
} satisfies Record<string, Screen>;

export type ScreenKey = keyof typeof SCREENS;

/** Widths generated for each screenshot (the originals are 1440 × 900). */
export const SCREEN_WIDTHS = [720, 1440] as const;
export const SCREEN_SIZE = { width: 1440, height: 900 } as const;

/** One entry per clip in the media contract (public/media/clips/<name>.*). */
export interface TourItem {
  clip: "launcher" | "editor" | "ai-agent" | "graph" | "tasks" | "ide-terminal" | "plugins" | "themes";
  title: string;
  shortcut?: string;
  summary: string;
  detail: string;
  screen: ScreenKey;
}

export const TOUR: TourItem[] = [
  {
    clip: "launcher",
    title: "Launcher",
    shortcut: "mod+k",
    summary: "One input for everything the app knows.",
    detail:
      "Commands, notes, projects, files, apps, events, tasks, memory, chats, bookmarks and clipboard items in one list. Prefixes narrow it: `>` commands, `#` tags, `/` files, `@` memory. {alt+space} opens it from anywhere.",
    screen: "launcher",
  },
  {
    clip: "editor",
    title: "Notes",
    shortcut: "mod+n",
    summary: "WYSIWYG writing, plain Markdown on disk.",
    detail:
      "Tabs, wikilinks, backlinks and unlinked mentions, YAML properties as editable rows, vault images — and every save becomes a Git version you can diff and restore.",
    screen: "editor",
  },
  {
    clip: "ai-agent",
    title: "AI agent",
    shortcut: "mod+j",
    summary: "Answers grounded in your own notes.",
    detail:
      "Streaming chat over all notes, a picked subset or the open note and its neighbours. Local through Ollama by default; OpenRouter if you add a key. Risky actions wait for your approval.",
    screen: "agentChat",
  },
  {
    clip: "graph",
    title: "Graph",
    shortcut: "mod+4",
    summary: "See how your ideas connect.",
    detail: "Every note is a dot, every `[[wikilink]]` a line. Filter by tag, drag to explore, double-click empty space to start a new note.",
    screen: "graph",
  },
  {
    clip: "tasks",
    title: "Tasks",
    shortcut: "mod+alt+c",
    summary: "Boards, plus every checkbox from every note.",
    detail:
      "Project boards with priorities, labels and checklists, and Note Tasks: each `- [ ]` in the vault as a board or list. Ticking one writes straight back to the Markdown, in Obsidian Tasks syntax.",
    screen: "noteTasks",
  },
  {
    clip: "ide-terminal",
    title: "IDE & terminal",
    shortcut: "mod+7",
    summary: "Monaco, Git and a real shell — next to your notes.",
    detail:
      "The VS Code editor with a file tree, source control and language servers, every Git repository in your project folders with live status, and a multi-tab PTY terminal.",
    screen: "ide",
  },
  {
    clip: "plugins",
    title: "Plugins",
    shortcut: "mod+alt+shift+i",
    summary: "Extend it without trusting it blindly.",
    detail:
      "Each plugin runs in its own Web Worker and gets only the permissions you grant — checked in the app and again in Rust. Word Count, Daily Review and Random Note ship as examples.",
    screen: "plugins",
  },
  {
    clip: "themes",
    title: "Themes",
    shortcut: "mod+shift+l",
    summary: "Warm graphite or warm paper.",
    detail:
      "Light and dark (or follow the system), four accents — Teal, Ember, Cobalt, Graphite — and a compact density. The terminal, code editor, graph and charts follow along.",
    screen: "homeLight",
  },
];

/** The nineteen workspaces, as grouped in the navigation rail. */
export const WORKSPACES: { group: string; items: { name: string; shortcut?: string; what: string }[] }[] = [
  {
    group: "Knowledge",
    items: [
      { name: "Home", shortcut: "mod+1", what: "Today, continue, pins, focus" },
      { name: "Notes", shortcut: "mod+2", what: "Tabbed Markdown editor" },
      { name: "Search", shortcut: "mod+3", what: "Keyword, fuzzy and semantic" },
      { name: "Graph", shortcut: "mod+4", what: "Every wikilink, mapped" },
      { name: "AI Notes", shortcut: "mod+5", what: "Answers you kept" },
      { name: "Memory", shortcut: "mod+6", what: "Facts the agent knows" },
      { name: "History", shortcut: "mod+shift+h", what: "Every version, restorable" },
      { name: "Export", what: "HTML, PDF, site, bundle" },
    ],
  },
  {
    group: "Build",
    items: [
      { name: "IDE", shortcut: "mod+7", what: "Monaco, Git, LSP" },
      { name: "Projects", shortcut: "mod+8", what: "Every repo, live status" },
      { name: "Terminal", shortcut: "mod+9", what: "Multi-tab PTY shell" },
    ],
  },
  {
    group: "Life",
    items: [
      { name: "Calendar", what: "Month, week, day, ICS" },
      { name: "Tasks", what: "Kanban and list boards" },
      { name: "Note Tasks", shortcut: "mod+alt+c", what: "Checkboxes from notes" },
    ],
  },
  {
    group: "System",
    items: [
      { name: "Monitor", what: "CPU, memory, disks, network" },
      { name: "Browser", what: "Embedded webviews, bookmarks" },
      { name: "Clipboard", shortcut: "mod+shift+v", what: "Searchable history" },
      { name: "Plugins", what: "Sandboxed, permissioned" },
      { name: "Sync & Backup", what: "End-to-end encrypted" },
    ],
  },
];

/** Shortcuts shown in the keyboard section (docs/TUTORIAL.md §29). */
export const SHORTCUTS: { keys: string; action: string; demo?: boolean }[] = [
  { keys: "mod+k", action: "Launcher and command palette", demo: true },
  { keys: "alt+space", action: "Launcher from anywhere, system-wide" },
  { keys: "mod+p", action: "Go to file" },
  { keys: "mod+j", action: "AI agent panel", demo: true },
  { keys: "mod+shift+n", action: "Quick capture to today's daily note" },
  { keys: "mod+shift+c", action: "Clip a web page as Markdown" },
  { keys: "mod+shift+v", action: "Clipboard history" },
  { keys: "mod+shift+h", action: "Every version of this note" },
  { keys: "mod+shift+r", action: "Related notes and tags" },
  { keys: "mod+shift+f", action: "Focus mode" },
  { keys: "mod+alt+t", action: "Start or pause the Pomodoro" },
  { keys: "mod+shift+l", action: "Light or dark theme", demo: true },
  { keys: "mod+slash", action: "Every shortcut, in one overlay", demo: true },
];
