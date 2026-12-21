/**
 * Grammar suggestions from LanguageTool (https://languagetool.org), as pure data: what is kept of its answers,
 * how the paragraphs are grouped into requests, and what isn't marked while writing.
 */

/** A possible mistake, by its position within its paragraph. */
export interface GrammarMatch {
  from: number;
  to: number;
  replacements: string[];
  /** Identifies it among the ignored ones: the rule and the sentence (if the sentence changes, it's looked at again) */
  key: string;
}

/** The part of a LanguageTool match that's used. */
export interface RawMatch {
  offset: number;
  length: number;
  sentence: string;
  replacements: { value: string }[];
  rule: { id: string; issueType: string; category: { id: string } };
}

const MAX_REPLACEMENTS = 4;
const IGNORED_LIMIT = 500;

/**
 * What isn't worth marking in a novel: spelling (the app has its own spellchecker, which knows the characters' names),
 * voseo (it's marked as a regional variety), punctuation and capitals (dialogue and broken sentences are on purpose) and style.
 */
const SKIPPED_CATEGORIES = new Set(["TYPOS", "LANGUAGE_VARIANTS", "TYPOGRAPHY", "PUNCTUATION", "CASING", "STYLE", "REDUNDANCY", "REPETITIONS_STYLE"]);
const SKIPPED_TYPES = new Set(["style", "whitespace", "locale-violation", "register"]);
/** …except these: a missing ¿ or ¡ */
const KEPT_RULES = new Set(["ES_QUESTION_MARK"]);

const worthMarking = ({ rule }: RawMatch) =>
  KEPT_RULES.has(rule.id) || (!SKIPPED_CATEGORIES.has(rule.category.id) && !SKIPPED_TYPES.has(rule.issueType));

/** Paragraphs sent together are separated like this (so each one is read on its own). */
export const PARAGRAPH_BREAK = "\n\n";

/** Splits the answer about several paragraphs into the suggestions for each one. */
export function matchesByParagraph(paragraphs: string[], raw: RawMatch[]): GrammarMatch[][] {
  let start = 0;
  return paragraphs.map((text) => {
    const base = start;
    start += text.length + PARAGRAPH_BREAK.length;
    return raw
      .filter((m) => m.offset >= base && m.offset + m.length <= base + text.length && m.length > 0 && worthMarking(m))
      .map((m) => ({
        from: m.offset - base,
        to: m.offset - base + m.length,
        replacements: m.replacements.slice(0, MAX_REPLACEMENTS).map((r) => r.value),
        key: `${m.rule.id}:${m.sentence.trim()}`,
      }));
  });
}

const encoder = new TextEncoder();
export const byteLength = (text: string) => encoder.encode(text).length;

/** The first paragraphs of `pending` that fit in a request of `maxBytes` (at least one, however long). */
export function takeBatch(pending: string[], maxBytes: number): string[] {
  const batch: string[] = [];
  let bytes = 0;
  for (const text of pending) {
    bytes += byteLength(text) + PARAGRAPH_BREAK.length;
    if (batch.length && bytes > maxBytes) break;
    batch.push(text);
  }
  return batch;
}

/**
 * Where the sentence being written starts, if the cursor is at the end of a paragraph and the sentence isn't
 * finished yet: half a sentence looks wrong when it isn't. Null if there's no such thing.
 */
export function unfinishedFrom(text: string, cursor: number): number | null {
  if (cursor < text.trimEnd().length) return null;
  const written = text.slice(0, cursor);
  if (/[.!?…][»”"')—\s]*$/.test(written)) return null;
  const ends = [...written.matchAll(/[.!?…][»”"')—]*\s/g)];
  const last = ends[ends.length - 1];
  return last ? last.index + last[0].length : 0;
}

export function parseIgnored(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : [];
  } catch { return []; }
}

/** Adds an ignored suggestion (only the most recent ones are kept). */
export const withIgnored = (ignored: string[], key: string): string[] =>
  ignored.includes(key) ? ignored : [...ignored, key].slice(-IGNORED_LIMIT);
