import { useSpell } from "../hooks/useSpell";
import { DEFAULT_TEXT_LANGUAGE, baseLanguage, type TextLanguage } from "../model/language";
import { normalizeWord, rankSuggestions, wordsOfName } from "./spellWords";
import type { SpellRequest, SpellResponse } from "./spell.worker";

/**
 * Spellchecker shared by all editors: a single dictionary (in a worker, in the project's language), a results cache and the
 * list of words accepted as correct (entity names and the project's custom dictionary).
 */

let worker: Worker | null = null;
let failed = typeof Worker === "undefined";
let nextId = 1;
let language: TextLanguage = DEFAULT_TEXT_LANGUAGE;
const waiting = new Map<number, (res: SpellResponse) => void>();

/** Result per word: true = misspelled. No entry = not asked yet. */
const wrong = new Map<string, boolean>();
/** Words already sent to the worker and still unanswered */
const inflight = new Map<string, Promise<void>>();
let known = new Set<string>();
/** Only those from the custom dictionary (the removable ones) */
let personal = new Set<string>();
const ignored = new Set<string>();
const listeners = new Set<() => void>();

type Request = { op: "check"; words: string[] } | { op: "suggest"; word: string };

function call(req: Request): Promise<SpellResponse> {
  if (!worker) {
    worker = new Worker(new URL("./spell.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<SpellResponse>) => {
      const done = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      done?.(e.data);
    };
    worker.onerror = (e) => {
      for (const done of waiting.values()) done({ id: 0, op: "error", message: e.message });
      waiting.clear();
      fail(e.message);
    };
  }
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ ...req, id, language } as SpellRequest);
  });
}

/** No dictionary means no spellchecker: it turns off (no underlines) instead of retrying forever */
function fail(message: string) {
  if (failed) return;
  console.error("Spellchecker:", message);
  failed = true;
  notify();
}

function notify() {
  for (const fn of listeners) fn();
}

export const spell = {
  /** Whether to mark errors (the user can turn it off; without a worker there's no spellchecker) */
  enabled: () => !failed && useSpell.getState().on,

  /** Notifies when something that may change the underlines changes (on/off, known words, ignored words) */
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },

  /** true = misspelled · false = correct · undefined = not known yet (call `check`) */
  status(word: string): boolean | undefined {
    const n = normalizeWord(word);
    if (known.has(n) || ignored.has(n)) return false;
    // A name's possessive ("Mara's")
    if (baseLanguage(language) === "en" && n.endsWith("'s") && known.has(n.slice(0, -2))) return false;
    return wrong.get(word);
  },

  /** Asks about the missing words. Resolves once they're in the cache. */
  async check(words: string[]): Promise<void> {
    if (failed) return;
    const fresh = words.filter((w) => !wrong.has(w) && !inflight.has(w));
    if (fresh.length) {
      const askedIn = language;
      const asking = call({ op: "check", words: fresh }).then((res) => {
        if (language !== askedIn) return; // changed meanwhile: whoever asked will ask again
        fresh.forEach((w) => inflight.delete(w));
        if (res.op !== "check") { fail(res.op === "error" ? res.message : "unexpected answer"); return; }
        const bad = new Set(res.wrong);
        for (const w of fresh) wrong.set(w, bad.has(w));
      });
      fresh.forEach((w) => inflight.set(w, asking));
    }
    await Promise.all(words.map((w) => inflight.get(w)));
  },

  async suggest(word: string): Promise<string[]> {
    if (failed) return [];
    const res = await call({ op: "suggest", word });
    if (res.op === "suggest") return rankSuggestions(word, res.suggestions);
    fail(res.op === "error" ? res.message : "unexpected answer");
    return [];
  },

  /** Changes the dictionary: everything is checked again */
  setLanguage(next: TextLanguage) {
    if (next === language) return;
    language = next;
    wrong.clear();
    inflight.clear();
    notify();
  },

  /** Entity names and words added to the project dictionary */
  setKnown(names: string[], dictionary: string[]) {
    const next = new Set<string>();
    for (const name of names) for (const w of wordsOfName(name)) next.add(w);
    personal = new Set(dictionary.map(normalizeWord));
    for (const w of personal) next.add(w);
    if (next.size === known.size && [...next].every((w) => known.has(w))) return;
    known = next;
    notify();
  },

  /** Whether the word is in the custom dictionary (to offer removing it) */
  inDictionary: (word: string) => personal.has(normalizeWord(word)),

  /** "Ignorar" (Ignore): stops marking it until the app is closed */
  ignore(word: string) {
    ignored.add(normalizeWord(word));
    notify();
  },
};

useSpell.subscribe(notify);
