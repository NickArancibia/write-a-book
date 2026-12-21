import { fold } from "../lib/text";
/** Spellchecker utilities that depend on neither the editor nor the dictionary (tested on their own). */

export interface Token {
  word: string;
  /** Position within the text (exclusive end) */
  start: number;
  end: number;
}

// Letters (with accents and diaereses), with inner apostrophes ("O'Neill"). Digits are matched so "3er" can be discarded.
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu;
const HAS_DIGIT = /\p{N}/u;
const HAS_LOWER = /\p{Ll}/u;

/** Words of a text worth checking. */
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(WORD)) {
    const word = m[0];
    if (!worthChecking(word)) continue;
    out.push({ word, start: m.index, end: m.index + word.length });
  }
  return out;
}

/** Like Word: skips words with digits and all-uppercase words (acronyms, Roman numerals). */
function worthChecking(word: string): boolean {
  if (HAS_DIGIT.test(word)) return false;
  if (word.length > 1 && !HAS_LOWER.test(word)) return false;
  return true;
}

/** Form used to compare known words (entity names, custom dictionary). */
export const normalizeWord = (w: string) => w.toLocaleLowerCase("es").replace(/’/g, "'");

/** Individual words of a name ("Valle Alto" → valle, alto), already normalized. */
export function wordsOfName(name: string): string[] {
  return tokenize(name).map((t) => normalizeWord(t.word));
}

const stripAccents = (s: string) => fold(s, "es");

/** Edit distance (with transpositions): how many single-letter changes separate two words. */
function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * Sorts suggestions: first those that only change accents ("algun" → "algún"), then the closest ones.
 * Keeps the initial capital of the typed word.
 */
export function rankSuggestions(word: string, suggestions: string[], max = 5): string[] {
  const plain = stripAccents(word);
  const lower = word.toLocaleLowerCase("es");
  const capital = word[0] !== word[0].toLocaleLowerCase("es");
  const seen = new Set<string>();
  return suggestions
    .map((s, i) => ({ s, i, accent: stripAccents(s) === plain ? 0 : 1, dist: editDistance(lower, s.toLocaleLowerCase("es")) }))
    .sort((x, y) => x.accent - y.accent || x.dist - y.dist || x.i - y.i)
    .map(({ s }) => (capital ? s[0].toLocaleUpperCase("es") + s.slice(1) : s))
    .filter((s) => (seen.has(s) || s === word ? false : (seen.add(s), true)))
    .slice(0, max);
}

/** Custom dictionary stored in the project (meta `dictionary`, JSON list). */
export function parseDictionary(raw: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((w): w is string => typeof w === "string" && w.trim() !== "").map(normalizeWord) : [];
  } catch {
    return [];
  }
}
