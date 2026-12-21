/** Inside the app (and not in the browser preview or the tests). */
export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Running on macOS (shortcut labels show ⌘ instead of Ctrl). */
export const isMac = typeof navigator !== "undefined" && navigator.platform.toLowerCase().includes("mac");

/** Label of the main modifier key for shortcuts shown in the interface. */
export const MOD_KEY = isMac ? "⌘" : "Ctrl";
