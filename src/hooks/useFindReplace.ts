import { StorageKey, createToggleSetting } from "../lib/settings";

/** Row to replace in the search bar: shown (true) or hidden. Starts hidden. */
export const useFindReplace = createToggleSetting(StorageKey.FindReplace, false);
