import { useSyncExternalStore } from "react";
import { useGrammar } from "../hooks/useGrammar";
import { DEFAULT_TEXT_LANGUAGE, TextLanguage } from "../model/language";
import { PARAGRAPH_BREAK, byteLength, matchesByParagraph, takeBatch, type GrammarMatch, type RawMatch } from "../model/grammar";

/**
 * Grammar check with LanguageTool's free public service (no account or key), shared by all editors. Its limits are per
 * internet connection: 20 requests and 75 KB a minute, 20 KB per request (https://dev.languagetool.org/public-http-api).
 * Hence one request at a time, spaced out, and never asking twice about the same paragraph.
 */
export const LANGUAGETOOL_URL = "https://languagetool.org/";
const API_URL = "https://api.languagetool.org/v2/check";
const MAX_BYTES = 15_000;
/** 20 requests a minute, with room to spare */
const MIN_GAP_MS = 3_200;
/** Wait per byte sent: 60 KB a minute */
const MS_PER_BYTE = 1;
const TIMEOUT_MS = 20_000;
/** After a failure (no internet, limits reached) */
const RETRY_MS = 60_000;
const CACHE_LIMIT = 3_000;
/** LanguageTool's codes. Its general Spanish is used for both: what's particular to each is left to the spellchecker. */
const CODES: Record<TextLanguage, string> = {
  [TextLanguage.SpanishLatinAmerica]: "es",
  [TextLanguage.SpanishSpain]: "es",
  [TextLanguage.EnglishUS]: "en-US",
  [TextLanguage.EnglishUK]: "en-GB",
};
let language: TextLanguage = DEFAULT_TEXT_LANGUAGE;

/** Suggestions by paragraph text. No entry = not asked yet. */
const cache = new Map<string, GrammarMatch[]>();
let ignored = new Set<string>();
/** What the editor being written in needs to know, the most urgent first */
let wanted: string[] = [];
let busy = false;
let notBefore = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let problem = false;
let request: AbortController | null = null;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((fn) => fn());

function setProblem(next: boolean) {
  if (problem === next) return;
  problem = next;
  notify();
}

function remember(text: string, matches: GrammarMatch[]) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  cache.set(text, matches);
}

/** Sends what's pending, when it can be sent. */
function pump() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (busy || !grammar.enabled()) return;
  wanted = wanted.filter((text) => !cache.has(text));
  if (!wanted.length) return;
  const wait = notBefore - Date.now();
  if (wait > 0) { timer = setTimeout(pump, wait); return; }
  busy = true;
  void send(takeBatch(wanted, MAX_BYTES)).finally(() => { busy = false; pump(); });
}

async function send(batch: string[]) {
  const text = batch.join(PARAGRAPH_BREAK);
  notBefore = Date.now() + Math.max(MIN_GAP_MS, byteLength(text) * MS_PER_BYTE);
  const askedIn = language;
  const controller = new AbortController();
  request = controller;
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(API_URL, { method: "POST", body: new URLSearchParams({ text, language: CODES[askedIn] }), signal: controller.signal });
    const answer = res.ok ? ((await res.json()) as { matches: RawMatch[] }) : null;
    if (language !== askedIn) return; // the answer is about another language
    if (answer) {
      const { matches } = answer;
      const results = matchesByParagraph(batch, matches);
      batch.forEach((paragraph, i) => remember(paragraph, results[i]));
    } else if (res.status === 400 || res.status === 413) {
      // It doesn't accept this text: don't insist
      batch.forEach((paragraph) => remember(paragraph, []));
    } else throw new Error(`LanguageTool: ${res.status}`);
    setProblem(false);
    notify();
  } catch {
    if (!grammar.enabled() || language !== askedIn) return; // turned off or changed meanwhile
    notBefore = Date.now() + RETRY_MS;
    setProblem(true);
  } finally {
    clearTimeout(timeout);
    request = null;
  }
}

export const grammar = {
  enabled: () => useGrammar.getState().on,

  /** Notifies when the marks may change (on/off, new answers, ignored suggestions). */
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  },

  /** Suggestions for a paragraph; undefined = not known yet (call `request`). */
  matches: (paragraph: string): GrammarMatch[] | undefined =>
    cache.get(paragraph)?.filter((m) => !ignored.has(m.key)),

  /** Asks about these paragraphs, the most urgent first. Replaces what was pending from before. */
  request(paragraphs: string[]) {
    wanted = [...new Set(paragraphs)];
    pump();
  },

  setLanguage(next: TextLanguage) {
    if (next === language) return;
    language = next;
    cache.clear();
    request?.abort();
    notify();
  },

  setIgnored(keys: string[]) {
    ignored = new Set(keys);
    notify();
  },
};

useGrammar.subscribe(({ on }) => {
  if (!on) {
    wanted = [];
    request?.abort();
    problem = false;
  }
  notify();
});

if (typeof window !== "undefined") {
  window.addEventListener("online", () => { if (problem) { notBefore = 0; pump(); } });
}

/** Whether the service can't be reached right now (it keeps trying on its own). */
export const useGrammarProblem = (): boolean => useSyncExternalStore(grammar.subscribe, () => problem);
