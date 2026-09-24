import { describe, expect, it } from "vitest";
import { escapeHtml, formatBytes, formatDate, formatDuration, formatRelativeMinutes } from "./format.ts";
import { fuzzyMatch, rankItems, scoreItem, type PaletteItem } from "./palette.ts";
import { canonicalShortcut, eventToShortcut, parseShortcut, shortcutKeys } from "./shortcuts.ts";

describe("format", () => {
  it("formats sizes in decimal units", () => {
    expect(formatBytes(0)).toBe("");
    expect(formatBytes(812)).toBe("812 B");
    expect(formatBytes(16_200_000)).toBe("16.2 MB");
    expect(formatBytes(1_887_602)).toBe("1.9 MB");
    expect(formatBytes(123_000_000)).toBe("123 MB");
    expect(formatBytes(2_500_000_000)).toBe("2.5 GB");
  });

  it("formats dates in UTC and durations as m:ss", () => {
    expect(formatDate("2026-09-23T23:30:00Z")).toBe("September 23, 2026");
    expect(formatDate("garbage")).toBe("");
    expect(formatDuration(85.77)).toBe("1:26");
    expect(formatDuration(9)).toBe("0:09");
    expect(formatDuration(undefined)).toBe("");
    expect(formatRelativeMinutes(60_000, 0)).toBe("in a minute");
    expect(formatRelativeMinutes(0, 10)).toBe("in a minute");
    expect(formatRelativeMinutes(17 * 60_000, 0)).toBe("in 17 minutes");
  });

  it("escapes HTML", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});

describe("shortcuts", () => {
  it("renders the app's notation for both keyboards", () => {
    expect(shortcutKeys("mod+shift+n", true)).toEqual(["⇧", "⌘", "N"]);
    expect(shortcutKeys("mod+shift+n", false)).toEqual(["Ctrl", "Shift", "N"]);
    expect(shortcutKeys("mod+alt+shift+i", true)).toEqual(["⌥", "⇧", "⌘", "I"]);
    expect(shortcutKeys("alt+space", false)).toEqual(["Alt", "Space"]);
    expect(shortcutKeys("mod+slash", true)).toEqual(["⌘", "/"]);
    expect(parseShortcut("Cmd+Option+K")).toEqual({ mod: true, ctrl: false, alt: true, shift: false, key: "k" });
  });

  it("maps key events, reading physical keys under Option", () => {
    const ev = (over: Partial<KeyboardEvent>) => ({ key: "", code: "", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over }) as KeyboardEvent;
    expect(eventToShortcut(ev({ key: "k", code: "KeyK", metaKey: true }), true)).toBe("mod+k");
    expect(eventToShortcut(ev({ key: "k", code: "KeyK", ctrlKey: true }), false)).toBe("mod+k");
    expect(eventToShortcut(ev({ key: "†", code: "KeyT", metaKey: true, altKey: true }), true)).toBe("mod+alt+t");
    expect(eventToShortcut(ev({ key: "L", code: "KeyL", metaKey: true, shiftKey: true }), true)).toBe("mod+shift+l");
    expect(eventToShortcut(ev({ key: "/", code: "Slash", metaKey: true }), true)).toBe("mod+slash");
    expect(eventToShortcut(ev({ key: "3", code: "Digit3", metaKey: true }), true)).toBe("mod+3");
    expect(eventToShortcut(ev({ key: "Meta", code: "MetaLeft", metaKey: true }), true)).toBeNull();
  });

  it("compares shortcuts regardless of order", () => {
    expect(canonicalShortcut("shift+mod+l")).toBe(canonicalShortcut("mod+shift+l"));
  });
});

describe("palette ranking", () => {
  const items: PaletteItem[] = [
    { id: "a", group: "Pages", title: "Download", keywords: ["install"] },
    { id: "b", group: "Pages", title: "Build from source", keywords: ["compile"] },
    { id: "c", group: "Sections", title: "Keyboard shortcuts", keywords: ["hotkeys"] },
    { id: "d", group: "Links", title: "Source on GitHub" },
  ];

  it("keeps order for an empty query", () => {
    expect(rankItems(items, "  ")).toEqual(items);
  });

  it("ranks prefix, word start, substring, keyword and fuzzy matches", () => {
    expect(scoreItem(items[0] as PaletteItem, "down")).toBe(100);
    expect(scoreItem(items[1] as PaletteItem, "source")).toBe(80);
    expect(scoreItem(items[0] as PaletteItem, "load")).toBe(60);
    expect(scoreItem(items[0] as PaletteItem, "inst")).toBe(50);
    expect(scoreItem(items[2] as PaletteItem, "kbrd")).toBe(20);
    expect(scoreItem(items[2] as PaletteItem, "zz")).toBeNull();
    expect(rankItems(items, "source").map((i) => i.id)).toEqual(["d", "b"]);
    expect(fuzzyMatch("clipboard", "clbrd")).toBe(true);
    expect(fuzzyMatch("clipboard", "drbl")).toBe(false);
  });
});
