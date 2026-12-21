/* Settings slice: project-wide values saved in the `meta` table: the timeline order, the
   spellchecker's project dictionary and the grammar suggestions ignored. */

import { MetaKey } from "../data/metaKeys";
import { withIgnored } from "../model/grammar";
import { EMPTY_TIMELINE } from "../model/timeline";
import { normalizeWord } from "../editor/spellWords";
import type { SettingsSlice, SliceCreator } from "./types";

export const createSettingsSlice: SliceCreator<SettingsSlice> = (set, get, { saveMeta }) => ({
  timeline: EMPTY_TIMELINE,
  dictionary: [],

  grammarIgnored: [],

  ignoreGrammar(key) {
    const next = withIgnored(get().grammarIgnored, key);
    if (next === get().grammarIgnored) return;
    set({ grammarIgnored: next });
    saveMeta(MetaKey.GrammarIgnored, next);
  },

  setTimeline(next) {
    set({ timeline: next });
    saveMeta(MetaKey.Timeline, next);
  },

  addToDictionary(word) {
    const w = normalizeWord(word);
    const current = get().dictionary;
    if (current.includes(w)) return;
    const next = [...current, w].sort((a, b) => a.localeCompare(b, "es"));
    set({ dictionary: next });
    saveMeta(MetaKey.Dictionary, next);
  },

  removeFromDictionary(word) {
    const w = normalizeWord(word);
    const next = get().dictionary.filter((d) => d !== w);
    set({ dictionary: next });
    saveMeta(MetaKey.Dictionary, next);
  },
});
