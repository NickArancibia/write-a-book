import { create } from "zustand";

/** Keys of the settings remembered across sessions (localStorage, shared by every project). */
export const StorageKey = {
  Lang: "wab.lang",
  /** "light" or "dark" (index.html reads it too) */
  Mode: "wab.mode",
  Sidebar: "wab.sidebar",
  Spellcheck: "wab.spell",
  Grammar: "wab.grammar",
  RecentProjects: "wab.recentProjects",
  MapRepeat: "wab.map.repeat",
  /** Chapter index of the whole-book screen, shown or hidden */
  BookIndex: "wab.bookIndex",
  /** Letter size in the reading view */
  ReadingSize: "wab.readingSize",
  /** Row to replace in the search bar, shown or hidden */
  FindReplace: "wab.findReplace",
  /** Last export choices (format and options) */
  Export: "wab.export",
} as const;
export type StorageKey = (typeof StorageKey)[keyof typeof StorageKey];

/** Reads a setting (null if missing, or when there is no localStorage, as in tests without a browser). */
export function readSetting(key: StorageKey): string | null {
  return typeof localStorage === "undefined" ? null : localStorage.getItem(key);
}

export function writeSetting(key: StorageKey, value: string) {
  if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
}

export interface ToggleSetting {
  on: boolean;
  toggle: () => void;
  set: (on: boolean) => void;
}

/**
 * An on/off setting remembered across sessions, as a zustand store (`useX((s) => s.on)`).
 * `values` are the strings stored for on/off (kept as they were, so existing settings still apply).
 */
export function createToggleSetting(key: StorageKey, defaultOn: boolean, values: [on: string, off: string] = ["on", "off"]) {
  const saved = readSetting(key);
  return create<ToggleSetting>((set, get) => ({
    on: saved === null ? defaultOn : saved === values[0],
    toggle() { get().set(!get().on); },
    set(on) {
      writeSetting(key, on ? values[0] : values[1]);
      set({ on });
    },
  }));
}
