import type { JSONContent } from "@tiptap/core";
import type { Mark as PMMark, Node as PMNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { isRich, parseRichJSON } from "../lib/richText";

/** Marks with an id on a passage of text (a passage can have several parts: other formatting, several paragraphs). */
export const TextMark = {
  Pending: "pending",
  Comment: "comment",
} as const;
export type TextMark = (typeof TextMark)[keyof typeof TextMark];

export const newMarkId = () => crypto.randomUUID().slice(0, 8);

/* ---------- In an open editor ---------- */

/** Ids of the `type` marks touched by the selection (or the cursor). */
export function markIdsInSelection(state: EditorState, type: TextMark): Set<string> {
  const ids = new Set<string>();
  const add = (marks: readonly PMMark[] | undefined) =>
    marks?.forEach((m) => { if (m.type.name === type) ids.add(m.attrs.id as string); });
  const { from, to, empty, $from } = state.selection;
  if (empty) {
    add($from.nodeBefore?.marks);
    add($from.nodeAfter?.marks);
  } else {
    state.doc.nodesBetween(from, to, (node) => { if (node.isText) add(node.marks); });
  }
  return ids;
}

/** Calls `visit` for every part of the text with one of those marks. */
export function forEachMarked(doc: PMNode, type: TextMark, ids: ReadonlySet<string>, visit: (mark: PMMark, from: number, to: number) => void) {
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const m of node.marks) {
      if (m.type.name === type && ids.has(m.attrs.id as string)) visit(m, pos, pos + node.nodeSize);
    }
  });
}

/** Where a mark starts and ends (null if it isn't in the document). */
export function markRange(doc: PMNode, type: TextMark, id: string): { from: number; to: number } | null {
  let range: { from: number; to: number } | null = null;
  forEachMarked(doc, type, new Set([id]), (_, from, to) => { range = { from: range?.from ?? from, to }; });
  return range;
}

/** Removes those marks across the whole document (the text stays); false if there were none. */
export function removeMarksById(doc: PMNode, tr: Transaction, type: TextMark, ids: ReadonlySet<string>): boolean {
  let found = false;
  forEachMarked(doc, type, ids, (mark, from, to) => {
    tr.removeMark(from, to, mark);
    found = true;
  });
  return found;
}

/* ---------- Over the stored JSON (no mounted editor) ---------- */

export interface MarkedText {
  id: string;
  /** Marked text */
  text: string;
  /** Context within the same paragraph */
  before: string;
  after: string;
  /** The mark's own data */
  attrs: Record<string, unknown>;
}

const CONTEXT = 80;

const trimBefore = (s: string) => (s.length > CONTEXT ? `…${s.slice(-CONTEXT).trimStart()}` : s);
const trimAfter = (s: string) => (s.length > CONTEXT ? `${s.slice(0, CONTEXT).trimEnd()}…` : s);

/** Lists a document's marked passages of one type, in order of appearance. */
export function collectMarked(doc: JSONContent | null | undefined, type: TextMark): MarkedText[] {
  if (!doc) return [];
  const byId = new Map<string, MarkedText>();

  const visitBlock = (block: JSONContent) => {
    const attrsOf = new Map<string, Record<string, unknown>>();
    const pieces = (block.content ?? []).map((n) => {
      const marks = n.type === "text" ? (n.marks ?? []).filter((m) => m.type === type && m.attrs?.id) : [];
      for (const m of marks) if (!attrsOf.has(m.attrs!.id)) attrsOf.set(m.attrs!.id, m.attrs!);
      return {
        text: n.type === "text" ? (n.text ?? "") : n.type === "hardBreak" ? " " : "",
        ids: marks.map((m) => m.attrs!.id as string),
      };
    });
    const join = (list: typeof pieces) => list.map((p) => p.text).join("");
    for (const [id, attrs] of attrsOf) {
      const first = pieces.findIndex((p) => p.ids.includes(id));
      let last = first;
      pieces.forEach((p, i) => { if (p.ids.includes(id)) last = i; });
      const text = join(pieces.filter((p) => p.ids.includes(id)));
      const after = trimAfter(join(pieces.slice(last + 1)));
      const prev = byId.get(id);
      if (prev) {
        prev.text = `${prev.text} ${text}`;
        prev.after = after;
      } else {
        byId.set(id, { id, text, before: trimBefore(join(pieces.slice(0, first))), after, attrs });
      }
    }
  };

  const walk = (node: JSONContent) => {
    const children = node.content ?? [];
    if (children.some((c) => c.type === "text" || c.type === "hardBreak")) visitBlock(node);
    else children.forEach(walk);
  };
  walk(doc);
  return [...byId.values()];
}

/** Texts remembered by the cache of `createMarkScanner` */
const SCAN_LIMIT = 500;

/**
 * Lists the marks of stored texts, remembering the result by text: what didn't change isn't parsed again.
 * `collect` gets the document (corrupted or old text has no marks).
 */
export function createMarkScanner<T>(type: TextMark, collect: (doc: JSONContent) => T[]): (value: string | undefined) => T[] {
  const cache = new Map<string, T[]>();
  return (value) => {
    if (!value || !isRich(value) || !value.includes(`"${type}"`)) return [];
    const hit = cache.get(value);
    if (hit) return hit;
    const doc = parseRichJSON(value);
    const out = doc ? collect(doc) : [];
    if (cache.size > SCAN_LIMIT) cache.clear();
    cache.set(value, out);
    return out;
  };
}
