/** What changed between two versions of a text, word by word, as HTML. */

import { escapeHtml } from "../lib/format.ts";

type Part = { kind: "same" | "added" | "removed"; words: string[] };

/** The longest common run of words decides what stayed. */
export function diffWords(before: string, after: string): Part[] {
  const a = before.split(" ").filter(Boolean);
  const b = after.split(" ").filter(Boolean);
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  const at = (i: number, j: number): number => table[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      (table[i] as number[])[j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const parts: Part[] = [];
  const push = (kind: Part["kind"], word: string) => {
    const last = parts[parts.length - 1];
    if (last?.kind === kind) last.words.push(word);
    else parts.push({ kind, words: [word] });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push("same", a[i] as string);
      i++;
      j++;
    } else if (j < b.length && (i === a.length || at(i, j + 1) >= at(i + 1, j))) push("added", b[j++] as string);
    else push("removed", a[i++] as string);
  }
  return parts;
}

/** A version next to the one before it: new words marked, lost ones struck through. */
export function versionHtml(before: string[] | null, after: string[]): string {
  const count = Math.max(before?.length ?? 0, after.length);
  let html = "";
  for (let i = 0; i < count; i++) {
    const inner = diffWords(before?.[i] ?? "", after[i] ?? "")
      .map(({ kind, words }) => {
        const text = escapeHtml(words.join(" "));
        return kind === "added" ? `<ins>${text}</ins>` : kind === "removed" ? `<del>${text}</del>` : text;
      })
      .join(" ");
    html += `<p>${inner}</p>`;
  }
  return html;
}
