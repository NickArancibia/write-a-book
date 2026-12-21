import { StorageKey, createToggleSetting } from "../lib/settings";

/** Light mode (true) or dark mode (false). Starts light, whatever the system's preference. */
export const useLightMode = createToggleSetting(StorageKey.Mode, true, ["light", "dark"]);
