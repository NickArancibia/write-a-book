import { StorageKey, createToggleSetting } from "../lib/settings";

/** Sidebar open (true) or collapsed to a narrow strip (false). Starts open. */
export const useSidebar = createToggleSetting(StorageKey.Sidebar, true, ["open", "closed"]);
