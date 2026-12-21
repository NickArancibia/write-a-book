import { docText, isRich, parseRichJSON } from "../lib/richText";

/** A word: a run of letters or digits; "año-luz" (light-year) is one. */
export const WORD = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

/** Counts words. */
export function countWords(text: string): number {
  return text.match(WORD)?.length ?? 0;
}

/** Word count of a stored value (editor JSON or plain text). */
export function wordsOf(value: string | undefined): number {
  if (!value) return 0;
  return countWords(isRich(value) ? docText(parseRichJSON(value)) : value);
}
