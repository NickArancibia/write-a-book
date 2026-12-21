import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Mark as PMMark, Node as PMNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { TextMark } from "./markedText";
import { findTextMatches, type FindOptions, type TextRange } from "./search";

/** Set on the changes made by find and replace and by the corrections: they don't count as written for the daily goal. */
export const REPLACED_META = "wabReplaced";

const ID_MARKS: string[] = Object.values(TextMark);

/**
 * Replaces a passage keeping its formatting. (`tr.insertText` drops the pending items and comments that end right
 * there, and with a single word marked the whole reminder was lost.)
 */
export function replaceText(tr: Transaction, { from, to }: TextRange, text: string): Transaction {
  if (!text) return tr.delete(from, to);
  let marks: readonly PMMark[] | null = null;
  tr.doc.nodesBetween(from, to, (node) => {
    if (!node.isText) return;
    if (!marks) marks = node.marks;
    else for (const m of node.marks) if (ID_MARKS.includes(m.type.name)) marks = m.addToSet(marks);
  });
  return tr.replaceWith(from, to, tr.doc.type.schema.text(text, marks ?? []));
}

/** The replacement with the capitals of what it replaces: "casa → hogar" also turns "Casa" into "Hogar" and "CASA" into "HOGAR". */
export function matchCase(found: string, replacement: string): string {
  const upper = found.toLocaleUpperCase();
  if (found === found.toLocaleLowerCase()) return replacement;
  if (found === upper && found.length > 1) return replacement.toLocaleUpperCase();
  const [first = "", ...rest] = replacement;
  return found[0] === upper[0] ? first.toLocaleUpperCase() + rest.join("") : replacement;
}

/**
 * Matches to change when replacing all of them. When the replacement contains what's searched ("Ana" → "Ana María"),
 * the places that already say it are left alone, instead of ending up as "Ana María María".
 */
export function matchesToReplace(doc: PMNode, query: string, replacement: string, options: FindOptions): TextRange[] {
  const matches = findTextMatches(doc, query, options);
  const already = findTextMatches(doc, replacement, options);
  return matches.filter((m) => !already.some((a) => a.from <= m.from && a.to >= m.to && a.to - a.from > m.to - m.from));
}

/** Replaces those matches in one step (a single undo). `exact` writes the replacement just as it was typed. */
export function replaceMatches(editor: Editor, matches: TextRange[], replacement: string, exact: boolean) {
  const { state, view } = editor;
  const tr = closeHistory(state.tr).setMeta(REPLACED_META, true);
  // Last to first, so the earlier positions stay valid
  for (const m of [...matches].sort((a, b) => b.from - a.from)) {
    replaceText(tr, m, exact ? replacement : matchCase(state.doc.textBetween(m.from, m.to), replacement));
  }
  view.dispatch(tr);
}
