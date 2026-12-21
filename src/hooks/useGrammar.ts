import { StorageKey, createToggleSetting, readSetting } from "../lib/settings";

/** Grammar check on or off. Starts off: it sends the text to LanguageTool's servers, so it's the writer's choice. */
export const useGrammar = createToggleSetting(StorageKey.Grammar, false);

/** Whether it has ever been turned on (the first time, it's explained before). */
export const grammarExplained = () => readSetting(StorageKey.Grammar) !== null;
