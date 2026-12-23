/**
 * How AETHER reads a to-do line: the code of the app itself
 * (AETHER-OS `src/lib/planner/plan.ts`), for the visitor to try.
 * Only the checks TypeScript wants here are added.
 */

export type TaskPriority = "none" | "low" | "medium" | "high" | "urgent";

const pad = (n: number): string => String(n).padStart(2, "0");

/** Local calendar date as `YYYY-MM-DD`. */
export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function addDaysIso(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** `HH:MM` of a minute of the day. */
export function clock(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

const WEEKDAYS: Record<string, number> = {
  monday: 1, mon: 1, montag: 1, mo: 1,
  tuesday: 2, tue: 2, dienstag: 2, di: 2,
  wednesday: 3, wed: 3, mittwoch: 3, mi: 3,
  thursday: 4, thu: 4, donnerstag: 4, do: 4,
  friday: 5, fri: 5, freitag: 5, fr: 5,
  saturday: 6, sat: 6, samstag: 6, sa: 6,
  sunday: 0, sun: 0, sonntag: 0, so: 0,
};
/** Two-letter forms double as German words ("so", "do", "mi"): only accepted after "am"/"on". */
const AMBIGUOUS = new Set(["mo", "di", "mi", "do", "fr", "sa", "so", "sun", "sat", "wed"]);

/** What the quick-add line means. */
export interface QuickTask {
  title: string;
  due: string | null;
  priority: TaskPriority;
}

function parseDatePhrase(phrase: string, today: string): string | null {
  const text = phrase.toLowerCase().trim();
  if (text === "today" || text === "heute") return today;
  if (text === "tomorrow" || text === "morgen") return addDaysIso(today, 1);
  if (text === "übermorgen") return addDaysIso(today, 2);
  if (text === "next week" || text === "nächste woche") {
    const weekday = new Date(`${today}T12:00:00`).getDay();
    return addDaysIso(today, ((8 - weekday) % 7) || 7);
  }
  const inDays = /^in (\d{1,3}) (day|tag|week|woche)(s|en?|n)?$/.exec(text);
  if (inDays) return addDaysIso(today, Number(inDays[1]) * (/^[wW]/.test(inDays[2] ?? "") ? 7 : 1));
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return valid(text);
  const german = /^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/.exec(text);
  if (german) {
    const month = (german[2] ?? "").padStart(2, "0");
    const day = (german[1] ?? "").padStart(2, "0");
    if (german[3]) return valid(`${german[3]}-${month}-${day}`);
    const thisYear = valid(`${today.slice(0, 4)}-${month}-${day}`);
    return thisYear && thisYear < today ? valid(`${Number(today.slice(0, 4)) + 1}-${month}-${day}`) : thisYear;
  }
  const named = /^(on |am |next |nächsten |kommenden )?([a-zäöü]+)$/.exec(text);
  const name = named?.[2] ?? "";
  const weekday = named ? WEEKDAYS[name] : undefined;
  if (named && weekday !== undefined && (named[1] || !AMBIGUOUS.has(name))) {
    const current = new Date(`${today}T12:00:00`).getDay();
    return addDaysIso(today, ((weekday - current + 7) % 7) || 7);
  }
  return null;
}

/** `18 Uhr`, `um 18:30`, `at 6pm` or `18:00` at the end of a line, as `HH:MM`. */
function takeTime(line: string): { rest: string; time: string | null } {
  const match = /^(.*?\S)\s+(?:(um|at)\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(uhr|am|pm)?$/i.exec(line);
  if (match) {
    const [, rest = "", lead, h, m, unit] = match;
    // A bare number ("Kapitel 2") is not a time.
    if (lead || unit || (m && line.includes(":"))) {
      const half = unit?.toLowerCase();
      const hour = half === "pm" || half === "am" ? (Number(h) % 12) + (half === "pm" ? 12 : 0) : Number(h);
      if (hour < 24 && Number(m ?? 0) < 60) return { rest, time: clock(hour * 60 + Number(m ?? 0)) };
    }
  }
  return { rest: line, time: null };
}

/** The date at the end of a line, and the words before it. */
function takeDate(line: string, today: string): { title: string; due: string } | null {
  const words = line.split(" ");
  for (let count = Math.min(3, words.length - 1); count >= 1; count--) {
    const phrase = words.slice(-count).join(" ").replace(/^(bis|by|until|due) /i, "");
    const due = parseDatePhrase(phrase, today);
    if (!due) continue;
    const title = words.slice(0, -count).join(" ").replace(/\s+(bis|by|until|due)$/i, "");
    return { title, due };
  }
  return null;
}

function valid(iso: string): string | null {
  return addDaysIso(iso, 0) === iso ? iso : null;
}

/**
 * Read `Call Anna tomorrow !high` (or `… am Freitag !hoch`, `… 24.12.`,
 * `… in 3 days`, `Abgabe bis Freitag 18 Uhr`). A date counts only at the end
 * of the line (tags may follow), so words like "tomorrow" inside a title stay
 * part of it. To-dos have no time of day, so a time stays in the title.
 */
export function parseQuickTask(input: string, today: string): QuickTask {
  let title = input.trim().replace(/\s+/g, " ");
  let priority: TaskPriority = "none";
  const PRIORITIES: Record<string, TaskPriority> = {
    low: "low", niedrig: "low", medium: "medium", mittel: "medium", high: "high", hoch: "high", urgent: "urgent", dringend: "urgent",
  };
  title = title
    .replace(/(^|\s)!([a-zA-Z]+)(?=\s|$)/g, (whole, before: string, word: string) => {
      const found = PRIORITIES[word.toLowerCase()];
      if (!found) return whole;
      priority = found;
      return before;
    })
    .replace(/\s+/g, " ")
    .trim();
  const tags = /(\s+#[^\s#]+)+$/.exec(title)?.[0] ?? "";
  const bare = title.slice(0, title.length - tags.length);
  const { rest, time } = takeTime(bare);
  const dated = takeDate(rest, today);
  if (!dated) return { title, due: null, priority };
  return { title: `${dated.title}${time ? ` ${time}` : ""}${tags}`, due: dated.due, priority };
}

/** "Friday, December 25" for a due date. */
export function dueWords(due: string): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${due}T12:00:00Z`));
}
