/**
 * The words and pictures of the landing page. In prose, `code` becomes <code>.
 * Every sentence describes AETHER-OS 0.4 as it is in the repository (README,
 * docs/TUTORIAL.md, docs/features/*.md, CHANGELOG.md): no plans, no promises.
 */

/** A picture in `public/pictures`, as `<id>-<width>.webp` (see README, "Pictures"). */
export interface Picture {
  width: number;
  height: number;
  /** Widths there are files for, smallest first. */
  widths: number[];
}

export const PICTURES = {
  hero: { width: 3092, height: 1684, widths: [960, 1600, 3092] },
  planner: { width: 2452, height: 1604, widths: [960, 1600, 2452] },
  "planner-phone": { width: 1092, height: 1404, widths: [640, 1092] },
  note: { width: 1906, height: 1604, widths: [960, 1600, 1906] },
  "note-phone": { width: 626, height: 1404, widths: [626] },
  code: { width: 2372, height: 1324, widths: [960, 1600, 2372] },
  "code-phone": { width: 1080, height: 1324, widths: [640, 1080] },
  project: { width: 2452, height: 1684, widths: [960, 1600, 2452] },
  "project-phone": { width: 1092, height: 1404, widths: [640, 1092] },
  study: { width: 2052, height: 1004, widths: [960, 1600, 2052] },
  "study-phone": { width: 1092, height: 1004, widths: [640, 1092] },
  history: { width: 2532, height: 1404, widths: [960, 1600, 2532] },
  "history-phone": { width: 1090, height: 1220, widths: [640, 1090] },
} satisfies Record<string, Picture>;

export type PictureId = keyof typeof PICTURES;

/** One hour of the day the page walks through. */
export interface Stop {
  time: string;
  title: string;
  text: string;
  picture: PictureId;
  /** The same view, narrower, for phones. */
  phone: PictureId;
  alt: string;
}

export const DAY: Stop[] = [
  {
    time: "08:30",
    title: "See what is due",
    text: "Tasks from your boards and checkboxes from your notes stand in one list, next to the calendar. Type “hand in exercise 4 friday 6pm” and the date is set.",
    picture: "planner",
    phone: "planner-phone",
    alt: "The planner: tasks for today, tomorrow and the week on the left, a calendar day with a lecture, lunch and a study group on the right",
  },
  {
    time: "10:15",
    title: "Take notes in the lecture",
    text: "Headings, formulas, code and pictures, written in place. On disk every note is a plain Markdown file, so any other editor can open it too.",
    picture: "note",
    phone: "note-phone",
    alt: "A lecture note about heaps with a formula, a table, a code block and two checkboxes",
  },
  {
    time: "14:00",
    title: "Write the code and run it",
    text: "The editor is Monaco, the one inside VS Code. Run starts the file in a real terminal below it. Search and Git sit next to the file tree.",
    picture: "code",
    phone: "code-phone",
    alt: "A Python file in the code editor and its output in the terminal: travel times from Stuttgart to other cities",
  },
  {
    time: "16:10",
    title: "Answer the pull request",
    text: "Each project has a page with its README, your to-dos and the open issues and pull requests on GitHub. Pull and push are buttons. GitHub’s command line tool has to be installed for the issues.",
    picture: "project",
    phone: "project-phone",
    alt: "The page of a project with README, Git status, to-dos and open pull requests and issues from GitHub",
  },
];

export const EVENING: Stop[] = [
  {
    time: "20:00",
    title: "Learn it for the exam",
    text: "Write a question and its answer into any note, with two colons between them. AETHER asks again shortly before you would forget, using the FSRS method.",
    picture: "study",
    phone: "study-phone",
    alt: "A flashcard asking why Dijkstra fails with negative weights, its answer, and four buttons to rate it",
  },
  {
    time: "21:30",
    title: "Get back what you deleted",
    text: "Every save becomes a version in a Git repository inside your notes folder. Compare any two and bring back one paragraph or the whole note.",
    picture: "history",
    phone: "history-phone",
    alt: "The history of a thesis chapter: a list of versions and the lines that were brought back",
  },
];

/** What stays on the computer and what does not. */
export const BOUNDARY: { what: string; where: string }[] = [
  { what: "Notes", where: "In a folder you choose, as Markdown files." },
  { what: "Tasks, calendar, chats", where: "In the app’s own folder on your computer." },
  { what: "Assistant", where: "Optional. It runs on your computer with Ollama, or with a cloud model if you enter your own OpenRouter key. It asks before it runs a command or deletes something." },
  { what: "GitHub", where: "Is asked when you clone, pull or push, open a project’s page, or look for an update." },
  { what: "Sync", where: "Optional. Everything is encrypted before it reaches the shared folder you pick, for example in iCloud Drive or Dropbox." },
  { what: "Usage data", where: "None. There is no account and no tracking, in the app and on this page." },
];

/** The seven places in the app's dock, with their views. */
export const PLACES: { name: string; shortcut: string; views: string[] }[] = [
  { name: "Today", shortcut: "mod+1", views: ["Today", "Planner", "Focus timer"] },
  { name: "Notes", shortcut: "mod+2", views: ["Editor", "Flashcards", "Graph", "Saved answers", "Memory", "History", "Export"] },
  { name: "Calendar", shortcut: "mod+3", views: ["Calendar", "Boards", "To-dos from notes"] },
  { name: "Code", shortcut: "mod+4", views: ["Projects", "Editor", "Terminal"] },
  { name: "Files", shortcut: "mod+5", views: ["Folders", "Photos, films and music", "PDF beside your notes"] },
  { name: "Web", shortcut: "mod+6", views: ["Browser", "Saving pages as notes"] },
  { name: "System", shortcut: "mod+7", views: ["Apps", "Calculator and timer", "Monitor", "Clipboard", "Sync and backup", "Plugins"] },
];
