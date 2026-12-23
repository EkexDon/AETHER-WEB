/** What visitors can try: a to-do line, the versions of a text, the places of the app. */

import { dueWords, parseQuickTask, todayIso } from "../lib/quick-task.ts";

const PRIORITY = { none: "None", low: "Low", medium: "Medium", high: "High", urgent: "Urgent" } as const;

export function initTaskLine(): void {
  const form = document.querySelector<HTMLFormElement>("[data-task-line]");
  const input = form?.querySelector("input");
  const title = form?.querySelector("[data-task-title]");
  const due = form?.querySelector("[data-task-due]");
  const priority = form?.querySelector("[data-task-priority]");
  if (!form || !input || !title || !due || !priority) return;
  const read = () => {
    const task = parseQuickTask(input.value, todayIso());
    title.textContent = task.title || "Nothing yet";
    due.textContent = task.due ? dueWords(task.due) : "No date";
    priority.textContent = PRIORITY[task.priority];
  };
  input.addEventListener("input", read);
  form.addEventListener("submit", (e) => e.preventDefault());
  form.querySelectorAll("[data-task-example]").forEach((button) =>
    button.addEventListener("click", () => {
      input.value = button.textContent ?? "";
      read();
    }),
  );
  read();
}

export function initVersions(): void {
  const root = document.querySelector<HTMLElement>("[data-versions]");
  const slider = root?.querySelector<HTMLInputElement>("input[type=range]");
  const number = root?.querySelector("[data-version-number]");
  const note = root?.querySelector("[data-version-note]");
  if (!root || !slider || !number || !note) return;
  const states = [...root.querySelectorAll<HTMLElement>("[data-version]")];
  // As tall as the longest version, so nothing below jumps.
  const measure = () => {
    const box = root.querySelector<HTMLElement>(".version-text");
    if (!box) return;
    box.style.minHeight = "";
    const heights = states.map((s) => {
      const { hidden } = s;
      s.hidden = false;
      const height = s.offsetHeight;
      s.hidden = hidden;
      return height;
    });
    box.style.minHeight = `${Math.max(...heights)}px`;
  };
  const show = () => {
    const index = Number(slider.value);
    states.forEach((s, i) => (s.hidden = i !== index));
    const text = states[index]?.dataset.note ?? "";
    number.textContent = String(index + 1);
    note.textContent = text;
    slider.setAttribute("aria-valuetext", `Version ${index + 1}: ${text}`);
    slider.style.setProperty("--part", String(index / (states.length - 1)));
  };
  slider.addEventListener("input", show);
  window.addEventListener("resize", measure, { passive: true });
  void document.fonts.ready.then(measure);
  show();
}

export function initPlaces(): void {
  const root = document.querySelector<HTMLElement>("[data-places]");
  if (!root) return;
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-place]")];
  const open = (chosen: HTMLButtonElement) => {
    for (const button of buttons) {
      const isOpen = button === chosen;
      button.setAttribute("aria-expanded", String(isOpen));
      button.closest("li")?.classList.toggle("is-open", isOpen);
    }
  };
  buttons.forEach((button, i) => {
    button.addEventListener("click", () => open(button));
    button.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      const next = buttons[i + step];
      if (!step || !next) return;
      e.preventDefault();
      next.focus();
      open(next);
    });
  });
}
