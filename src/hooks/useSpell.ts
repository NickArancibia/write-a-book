import { StorageKey, createToggleSetting } from "../lib/settings";

/** Spellchecker on or off (marks spelling errors while typing). Starts on. */
export const useSpell = createToggleSetting(StorageKey.Spellcheck, true);
