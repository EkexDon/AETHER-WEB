import { describe, expect, it } from "vitest";
import { TASK_LINES } from "../content/data.ts";
import { dueWords, parseQuickTask, todayIso } from "./quick-task.ts";

const TODAY = "2026-12-22"; // a Tuesday

// The same cases as in the app (src/lib/planner/plan.test.ts).
describe("parseQuickTask", () => {
  it.each([
    ["Call Anna tomorrow !high", "Call Anna", "2026-12-23", "high"],
    ["Bericht abgeben am Freitag !hoch", "Bericht abgeben", "2026-12-25", "high"],
    ["Standup tuesday", "Standup", "2026-12-29", "none"],
    ["Plan trip next week", "Plan trip", "2026-12-28", "none"],
    ["Steuer in 2 Wochen", "Steuer", "2027-01-05", "none"],
    ["Geschenke 24.12.", "Geschenke", "2026-12-24", "none"],
    ["Urlaub 3.1.", "Urlaub", "2027-01-03", "none"],
    ["Hand in exercise 5 friday 6pm", "Hand in exercise 5 18:00", "2026-12-25", "none"],
  ])("%s", (input, title, due, priority) => {
    expect(parseQuickTask(input, TODAY)).toEqual({ title, due, priority });
  });

  it("leaves words that are no date alone", () => {
    for (const text of ["Buy bread for tomorrow's breakfast", "tomorrow", "Sort 31.2.", "Lies Kapitel 2", ""]) {
      expect(parseQuickTask(text, TODAY), text).toEqual({ title: text, due: null, priority: "none" });
    }
  });

  it("understands every example on the page", () => {
    for (const line of TASK_LINES) expect(parseQuickTask(line, TODAY).due, line).not.toBeNull();
    expect(dueWords("2026-12-25")).toBe("Friday, December 25");
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
