/**
 * The words, pictures and films of the landing page. Every sentence describes
 * AETHER-OS 0.6 as it is in the repository (README, docs/TUTORIAL.md,
 * docs/features/*.md, CHANGELOG.md): no plans, no promises.
 */

/** A picture in `public/pictures`, as `<id>-<width>.webp` (see README, "Pictures and films"). */
export interface Picture {
  width: number;
  height: number;
  /** Widths there are files for, smallest first. */
  widths: number[];
}

const PLACE: Picture = { width: 2716, height: 1616, widths: [960, 1600, 2716] };

export const PICTURES = {
  hero: { width: 3092, height: 1684, widths: [960, 1600, 3092] },
  "place-today": PLACE,
  "place-notes": PLACE,
  "place-calendar": PLACE,
  "place-code": PLACE,
  "place-files": PLACE,
  "place-web": PLACE,
  "place-system": PLACE,
} satisfies Record<string, Picture>;

export type PictureId = keyof typeof PICTURES;

/**
 * Films in `public/films`: `<id>.webm` (AV1), `<id>.mp4` (H.264) and a still
 * `<id>-<width>.webp`; the same with `-phone` for the closer, upright cut.
 */
export const FILM_SIZE = { width: 1920, height: 1080, widths: [960, 1920] } as const;
export const PHONE_FILM_SIZE = { width: 1080, height: 1350, widths: [640, 1080] } as const;

export const FILMS = {
  day: "A day with AETHER: a task is planned, a lecture note written, code run and pushed, flashcards learned and a lost chapter restored",
  note: "A lecture note is written: a sentence, a formula that appears in place, and a to-do from the menu behind the slash key",
  "code-dark": "The starting city in a Python file is changed, the program runs and prints new travel times in the terminal",
  "project-dark": "Two commits are pushed from the page of a project, then a to-do is ticked off",
  planner: "A task is typed as “Hand in exercise 5 friday 6pm” and appears under its day",
  agent: "The assistant adds flashcards to a lecture note, then wants to run the tests of a project, waits for a yes and answers",
  "study-light": "A flashcard shows its question, then its answer, and is rated; the next card follows",
} as const;

export type FilmId = keyof typeof FILMS;

/** Where the scenes of the day film start, in seconds (printed by scripts/pictures/day-film.cjs). */
export const CHAPTERS: { name: string; at: number }[] = [
  { name: "Plan", at: 0 },
  { name: "Write", at: 8.67 },
  { name: "Run", at: 26.47 },
  { name: "Push", at: 36.43 },
  { name: "Learn", at: 45.87 },
  { name: "Restore", at: 55.9 },
];
export const DAY_LENGTH = 69.8;

/** The note of the film, as the file it is. */
export const NOTE_FILE = `# Heaps

Lecture 7 · [[Shortest paths]] · #algorithms

A heap is a tree that keeps the smallest item on top.

Every parent holds $a[i] \\le \\min(a[2i+1],\\ a[2i+2])$
and so on, down to the leaves.

- [ ] Draw the tree for 5, 3, 8, 1`;

/** Terms with an answer, set as rows. */
export interface Row {
  term: string;
  text: string;
}

export const NOTE_FACTS: Row[] = [
  { term: "Links", text: "Type two brackets and the name of a note. The other note shows who links to it." },
  { term: "Pictures", text: "Paste or drop them. They are saved in the same folder." },
  { term: "Formulas, tables, code", text: "Behind the slash key, or typed the way you know them from LaTeX and Markdown." },
  { term: "An Obsidian folder", text: "Works as it is. You can keep using both." },
];

export const PROJECT_FACTS: Row[] = [
  { term: "Start", text: "From a template for Python, Java, C, Rust, LaTeX or the web, or by cloning." },
  { term: "Edit", text: "Monaco, the editor inside VS Code, with search across the project and language servers." },
  { term: "Run", text: "One key runs the file in your own shell." },
  { term: "Share", text: "Commit, switch branches, pull and push without leaving the window." },
];

/** What the assistant does by itself, what it asks for, and what it keeps in mind. */
export const ASSISTANT: Row[] = [
  { term: "Does right away", text: "Look things up, write in a note, make flashcards, plan tasks and events. Each change can be undone." },
  { term: "Asks first", text: "Run a command, delete, move or upload something, look into your files or your clipboard." },
  { term: "Remembers", text: "Who is who, and how you want your answers. You can read, change and delete all of it." },
  { term: "Repeats", text: "“Every weekday at 8, tell me what is due.” It does so while the app is open, and the result waits on Today." },
];

/** Example lines for the to-do field. */
export const TASK_LINES = ["Hand in exercise 5 friday 6pm", "Call the library tomorrow !high", "Hausarbeit abgeben bis nächsten Montag", "Review in 3 days"];

/** A chapter on its way, for the slider. Paragraphs by version, oldest first. */
export const VERSIONS: { note: string; paragraphs: string[] }[] = [
  { note: "The first sentence", paragraphs: ["Personal search has to work without a server."] },
  { note: "A reason", paragraphs: ["Personal search has to work without a server. Most systems send notes to a data center first, which rules them out for lecture notes."] },
  {
    note: "A second paragraph",
    paragraphs: [
      "Personal search has to work without a server. Most systems send notes to a data center first, which rules them out for lecture notes and private projects.",
      "Keyword indexes answer in milliseconds and need no model.",
    ],
  },
  {
    note: "The comparison",
    paragraphs: [
      "Personal search has to work without a server. Most systems send notes to a data center first, which rules them out for lecture notes and private projects.",
      "Keyword indexes answer in milliseconds and need no model. Embeddings find notes that use other words for the same thing, at the price of a slower first run.",
    ],
  },
  { note: "Deleted by accident", paragraphs: ["Personal search has to work without a server."] },
  {
    note: "Brought back",
    paragraphs: [
      "Personal search has to work without a server. Most systems send notes to a data center first, which rules them out for lecture notes and private projects.",
      "Keyword indexes answer in milliseconds and need no model. Embeddings find notes that use other words for the same thing, at the price of a slower first run.",
    ],
  },
];

/** The seven places in the app's dock. */
export const PLACES: { name: string; shortcut: string; text: string; picture: PictureId; alt: string }[] = [
  { name: "Today", shortcut: "mod+1", text: "What is due, what comes next, and a timer for the work itself.", picture: "place-today", alt: "The planner with tasks on the left and the day’s events on the right" },
  { name: "Notes", shortcut: "mod+2", text: "Notes, flashcards, a map of your links, every earlier version, and export as PDF or website.", picture: "place-notes", alt: "The notes folder and a lecture note with a formula, a table and code" },
  { name: "Calendar", shortcut: "mod+3", text: "Month, week and day, boards for projects, and every checkbox from your notes.", picture: "place-calendar", alt: "A week in the calendar with lectures, a study group and climbing" },
  { name: "Code", shortcut: "mod+4", text: "Projects, editor and terminal.", picture: "place-code", alt: "A Python file in the editor with its output in the terminal below" },
  { name: "Files", shortcut: "mod+5", text: "Your folders with quick look, photos and music, and a PDF beside your notes.", picture: "place-files", alt: "The folder of a lecture with PDF files" },
  { name: "Web", shortcut: "mod+6", text: "A browser that saves a page as a note.", picture: "place-web", alt: "The start page of the browser with a search field" },
  { name: "System", shortcut: "mod+7", text: "Start apps, see what is running, look up what you copied, sync and back up.", picture: "place-system", alt: "Processor, memory and the running programs of the computer" },
];

/** What stays on the computer and what does not. */
export const BOUNDARY: Row[] = [
  { term: "Notes", text: "In a folder you choose, as Markdown files." },
  { term: "Tasks, calendar, chats", text: "In the app’s own folder on your computer." },
  { term: "Assistant", text: "Runs on your computer with Ollama, or with Claude or another cloud model if you enter your own API key. Before it looks into your files or clipboard, it asks and says where that goes. It can stay off." },
  { term: "GitHub", text: "Is asked when you clone, pull or push, open a project’s page, or look for or load an update." },
  { term: "Sync", text: "Encrypted before it reaches the shared folder you pick, for example in iCloud Drive or Dropbox." },
  { term: "Usage data", text: "None. There is no account and no tracking, in the app and on this page." },
];

/** Small things worth knowing. */
export const DETAILS: Row[] = [
  { term: "Search calculates", text: "Type 200 + 19% and the result is on top." },
  { term: "It forgives typos", text: "“Algoritms” still finds the note." },
  { term: "Two views at once", text: "Or a window of its own for the second screen." },
  { term: "Templates", text: "For notes you write again and again. They are Markdown files, too." },
  { term: "Export", text: "One note as PDF, or a whole folder as a website." },
  { term: "Clipboard", text: "Finds what you copied yesterday and leaves out passwords." },
  { term: "Calendar files", text: "Import and export as .ics." },
  { term: "Every shortcut", text: "In one searchable list, and yours to change." },
  { term: "Plugins", text: "Run apart from the app and only get what you allow." },
];

export const QUESTIONS: { question: string; answer: string }[] = [
  { question: "What does it cost?", answer: "Nothing. There is no paid version and no account." },
  { question: "Do I need the AI?", answer: "No. Notes, calendar, code and files work without it. If you want it, the app suggests a model that fits your computer’s memory and downloads it." },
  { question: "What happens to my notes if I stop using it?", answer: "They stay where they are. They are Markdown files in your folder, and any text editor opens them." },
  { question: "Why does my computer warn me at the first start?", answer: "The app is not signed with a paid certificate from Apple or Microsoft, so both ask once whether you trust it. The download page shows what to click and how to check the file." },
  { question: "Can I use Claude in it?", answer: "Yes, with your own API key from Anthropic. The notes a question needs are then sent there, and Anthropic bills the use. A claude.ai plan does not cover it." },
  { question: "How good is the assistant?", answer: "That depends on the model behind it. A small one on your computer answers questions and does single steps. For work in several steps, take one with about 7 billion parameters or more, or Claude. You see every step it takes." },
  { question: "How do I get a new version?", answer: "On Windows, on the Mac and with the Linux AppImage, press “Update now” in the settings. The app loads the new version, checks it and restarts. That works from version 0.5.0 on." },
  { question: "Is there an app for my phone?", answer: "No. AETHER runs on macOS, Windows and Linux." },
  { question: "Can I use it on two computers?", answer: "Yes. Choose a folder that both can reach, such as one in iCloud Drive, Dropbox or on a USB stick. Everything in it is encrypted with your passphrase. If you change a note on both sides, you see the two versions next to each other." },
  { question: "Can I read the source?", answer: "Yes, all of it is on GitHub, and you can build the app yourself. It does not have an open-source license yet." },
];
