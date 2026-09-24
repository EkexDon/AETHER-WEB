/** Ranking for the site launcher: prefix > word start > substring > keyword > fuzzy. */

export interface PaletteItem {
  id: string;
  group: string;
  title: string;
  hint?: string;
  keywords?: string[];
  shortcut?: string;
  href?: string;
  run?: () => void;
}

/** Letters of `query` appear in `text` in order ("clbrd" → "Clipboard"). */
export function fuzzyMatch(text: string, query: string): boolean {
  let i = 0;
  for (const ch of text) {
    if (ch === query[i]) i += 1;
    if (i === query.length) return true;
  }
  return query.length === 0;
}

export function scoreItem(item: PaletteItem, query: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const title = item.title.toLowerCase();
  if (title.startsWith(q)) return 100;
  if (title.split(/[\s/]+/).some((word) => word.startsWith(q))) return 80;
  if (title.includes(q)) return 60;
  const keywords = (item.keywords ?? []).map((k) => k.toLowerCase());
  if (keywords.some((k) => k.startsWith(q))) return 50;
  if (keywords.some((k) => k.includes(q))) return 40;
  if (q.length >= 3 && fuzzyMatch(title, q.replace(/\s+/g, ""))) return 20;
  return null;
}

/** Filter and sort; with an empty query the original order (and grouping) is kept. */
export function rankItems(items: PaletteItem[], query: string): PaletteItem[] {
  if (!query.trim()) return items;
  return items
    .map((item, index) => ({ item, index, score: scoreItem(item, query) }))
    .filter((x): x is { item: PaletteItem; index: number; score: number } => x.score !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((x) => x.item);
}
