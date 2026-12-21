import { StorageKey, createToggleSetting } from "../lib/settings";

/** Chapter index of the whole-book screen: shown (true) or hidden. Starts shown. */
export const useBookIndex = createToggleSetting(StorageKey.BookIndex, true);
