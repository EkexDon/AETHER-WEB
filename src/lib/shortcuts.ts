/**
 * Shortcut strings in the app's own notation ("mod+shift+n") rendered for
 * the visitor's keyboard, mirroring AETHER-OS `src/lib/shortcuts.ts`:
 * ⌃⌥⇧⌘ on macOS, Ctrl/Alt/Shift elsewhere (⌘ is Ctrl there).
 */

export interface ParsedShortcut {
  mod: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
}

export function parseShortcut(shortcut: string): ParsedShortcut {
  const parts = shortcut.toLowerCase().split("+").map((p) => p.trim()).filter(Boolean);
  const out: ParsedShortcut = { mod: false, ctrl: false, alt: false, shift: false, key: "" };
  for (const part of parts) {
    if (part === "mod" || part === "cmd" || part === "meta") out.mod = true;
    else if (part === "ctrl") out.ctrl = true;
    else if (part === "alt" || part === "option") out.alt = true;
    else if (part === "shift") out.shift = true;
    else out.key = part;
  }
  return out;
}

const KEY_LABELS: Record<string, string> = {
  space: "Space",
  enter: "↵",
  escape: "Esc",
  backslash: "\\",
  slash: "/",
  comma: ",",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
};

export function shortcutKeys(shortcut: string, mac: boolean): string[] {
  const s = parseShortcut(shortcut);
  const keys: string[] = [];
  if (mac) {
    if (s.ctrl) keys.push("⌃");
    if (s.alt) keys.push("⌥");
    if (s.shift) keys.push("⇧");
    if (s.mod) keys.push("⌘");
  } else {
    if (s.mod || s.ctrl) keys.push("Ctrl");
    if (s.alt) keys.push("Alt");
    if (s.shift) keys.push("Shift");
  }
  const label = KEY_LABELS[s.key] ?? (s.key.length === 1 ? s.key.toUpperCase() : s.key.charAt(0).toUpperCase() + s.key.slice(1));
  if (label) keys.push(label);
  return keys;
}

/** Normalise a key event into the notation above, e.g. "mod+shift+k". */
export function eventToShortcut(e: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">, mac: boolean): string | null {
  const mod = mac ? e.metaKey : e.ctrlKey;
  const ctrl = mac ? e.ctrlKey : false;
  // Option/Alt changes `key` ("å" for ⌥A), so read the physical key where possible.
  let key = "";
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3).toLowerCase();
  else if (/^Digit[0-9]$/.test(e.code)) key = e.code.slice(5);
  else if (e.code === "Space") key = "space";
  else if (e.code === "Backslash") key = "backslash";
  else if (e.code === "Slash") key = "slash";
  else if (e.code === "Comma") key = "comma";
  else if (e.key && e.key.length === 1) key = e.key.toLowerCase();
  if (!key || ["meta", "control", "alt", "shift"].includes(e.key.toLowerCase())) return null;
  const parts: string[] = [];
  if (ctrl) parts.push("ctrl");
  if (mod) parts.push("mod");
  if (e.altKey) parts.push("alt");
  if (e.shiftKey) parts.push("shift");
  parts.push(key);
  return parts.join("+");
}

/** Canonical form so "shift+mod+k" and "mod+shift+k" compare equal. */
export function canonicalShortcut(shortcut: string): string {
  const s = parseShortcut(shortcut);
  return [s.ctrl && "ctrl", s.mod && "mod", s.alt && "alt", s.shift && "shift", s.key].filter(Boolean).join("+");
}
