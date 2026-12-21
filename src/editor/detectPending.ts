/**
 * CURRENT USE: only to convert imported notes (hand-written to-dos become real
 * editor marks). In the app, to-dos are marked by hand.
 *
 * Detection of to-dos inside the text. Three forms are recognized:
 *   1. Italics with a keyword:           *pensar nombre*, _ver_, *missing*, *¿quién?*
 *   2. Explicit markers:                 TODO, PENDIENTE, TBD (uppercase)
 *   3. Parentheses with a keyword:       (acá ver si conviene…)
 */

export interface PendingMatch {
  start: number;
  end: number;
  /** Marked text, without asterisks or parentheses */
  text: string;
  /** Context snippet around the mark */
  before: string;
  after: string;
}

const KEYWORDS =
  /(^|[^\p{L}])(pensar|ver|missing|desarrollar|definir|falta|faltan|revisar|completar|decidir|chequear|investigar|pendiente|todo|tbd|tk|check|decide|fix)(?=$|[^\p{L}])|\?/iu;

const ITALIC_STAR = /(?<![*\p{L}\d])\*(?![\s*])([^*\n]+?)(?<!\s)\*(?!\*)/gu;
const ITALIC_UNDERSCORE = /(?<![_\p{L}\d])_(?![\s_])([^_\n]+?)(?<!\s)_(?![_\p{L}\d])/gu;
const EXPLICIT = /\b(?:TODO|PENDIENTE|TBD)\b:?[^\n]*/g;
const PAREN = /\(([^()\n]+)\)/g;

const CONTEXT = 70;

export function findPendingMatches(text: string): PendingMatch[] {
  if (!text) return [];
  const found: { start: number; end: number; inner: string }[] = [];

  for (const re of [ITALIC_STAR, ITALIC_UNDERSCORE]) {
    for (const m of text.matchAll(re)) {
      if (KEYWORDS.test(m[1])) found.push({ start: m.index!, end: m.index! + m[0].length, inner: m[1] });
    }
  }
  for (const m of text.matchAll(EXPLICIT)) {
    found.push({ start: m.index!, end: m.index! + m[0].length, inner: m[0] });
  }
  for (const m of text.matchAll(PAREN)) {
    if (KEYWORDS.test(m[1]) && !/^\s*\?/.test(m[1])) {
      found.push({ start: m.index!, end: m.index! + m[0].length, inner: m[1] });
    }
  }

  // Sort and drop overlaps (the first / longest wins)
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const result: PendingMatch[] = [];
  let lastEnd = -1;
  for (const f of found) {
    if (f.start < lastEnd) continue;
    lastEnd = f.end;
    result.push({
      start: f.start,
      end: f.end,
      text: f.inner.trim().replace(/^[*_]+|[*_]+$/g, "").trim(),
      before: context(text.slice(Math.max(0, f.start - CONTEXT), f.start), "before"),
      after: context(text.slice(f.end, f.end + CONTEXT), "after"),
    });
  }
  return result;
}

function context(s: string, side: "before" | "after"): string {
  // Stay within the same paragraph
  const parts = s.split("\n");
  let piece = side === "before" ? parts[parts.length - 1] : parts[0];
  piece = piece.replace(/^\s*[-+*]\s+/, "");
  const cut = side === "before" ? s.length >= CONTEXT && parts.length === 1 : s.length >= CONTEXT && parts.length === 1;
  return cut ? (side === "before" ? `…${piece.trimStart()}` : `${piece.trimEnd()}…`) : piece;
}
