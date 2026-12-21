/* Which text was written today, for the daily goal: deleting it subtracts, deleting text from another day doesn't.
   Kept as ranges per chapter, apart from the document: a mark would leave a trace of the day in the manuscript. */

import type { Node as PMNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { REPLACED_META } from "./replace";
import { WORD } from "./words";

/** [from, to) in document positions; sorted and without overlaps */
export type FreshRange = [from: number, to: number];

interface FreshDoc {
  /** Size of the document the ranges belong to: if it doesn't match, the text changed elsewhere and they're useless */
  size: number;
  /** Words already counted for the day */
  words: number;
  ranges: FreshRange[];
  /** Latest document, until it's counted */
  doc?: PMNode;
}

/** Letters of a passage (no spaces or punctuation: the clipboard may change them) and whether each was written today */
interface Passage { letters: string[]; fresh: boolean[] }

const LETTER = /[\p{L}\p{N}]/u;
/** Deleted passages remembered, to recognize them if they come back */
const MAX_REMOVED = 200;

let day = "";
let docs = new Map<string, FreshDoc>();
/** Deleted today, latest last. When it comes back (undo, cut and paste, dragging) it's as fresh as it was. */
let removed: Passage[] = [];
/** Where the last deletion was: holding Backspace makes one passage, as it does for undo */
let lastRemoval: { docId: string; at: number } | null = null;

function reset(newDay: string) {
  day = newDay;
  docs = new Map();
  removed = [];
  lastRemoval = null;
}

/* ---------- Ranges ---------- */

const covers = (ranges: FreshRange[], pos: number) => ranges.some(([from, to]) => from <= pos && pos < to);

function merge(ranges: FreshRange[]): FreshRange[] {
  const out: FreshRange[] = [];
  for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else if (to > from) out.push([from, to]);
  }
  return out;
}

const without = (ranges: FreshRange[], from: number, to: number): FreshRange[] =>
  ranges.flatMap(([a, b]): FreshRange[] => (b <= from || a >= to ? [[a, b]] : [[a, Math.min(b, from)], [Math.max(a, to), b]]))
    .filter(([a, b]) => b > a);

function lettersIn(doc: PMNode, from: number, to: number): { letter: string; pos: number }[] {
  const out: { letter: string; pos: number }[] = [];
  if (to <= from) return out;
  doc.nodesBetween(from, to, (node, start) => {
    let pos = start;
    for (const letter of node.text ?? "") {
      if (pos >= from && pos < to && LETTER.test(letter)) out.push({ letter, pos });
      pos += letter.length;
    }
  });
  return out;
}

/** Words written entirely today: fixing a letter of an old one doesn't make it new. */
export function freshWords(doc: PMNode, ranges: FreshRange[]): number {
  let count = 0;
  if (ranges.length === 0) return count;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const start = pos + 1;
    const near = ranges.filter(([from, to]) => to > start && from < start + node.content.size);
    if (near.length === 0) return false;
    for (const m of node.textBetween(0, node.content.size, " ", " ").matchAll(WORD)) {
      const from = start + m.index;
      const to = from + m[0].length;
      if (near.some(([a, b]) => a <= from && to <= b) || lettersIn(doc, from, to).every((l) => covers(near, l.pos))) count++;
    }
    return false;
  });
  return count;
}

/* ---------- What was deleted ---------- */

function remember(docId: string, passage: Passage, from: number, to: number) {
  const last = removed[removed.length - 1];
  const follows = last && lastRemoval?.docId === docId;
  if (follows && to === lastRemoval!.at) {
    last.letters = passage.letters.concat(last.letters);
    last.fresh = passage.fresh.concat(last.fresh);
  } else if (follows && from === lastRemoval!.at) {
    last.letters = last.letters.concat(passage.letters);
    last.fresh = last.fresh.concat(passage.fresh);
  } else if (passage.letters.length) {
    removed.push(passage);
    if (removed.length > MAX_REMOVED) removed.shift();
  } else return;
  lastRemoval = { docId, at: from };
}

/** If that text was deleted today, which letters were fresh. It's taken out: pasting it twice doesn't count twice. */
function recall(letters: string[]): boolean[] | null {
  const text = letters.join("");
  for (let i = removed.length - 1; i >= 0; i--) {
    const p = removed[i];
    const at = p.letters.join("").lastIndexOf(text);
    if (at < 0) continue;
    // `at` counts UTF-16 units; some letters take two
    const start = [...p.letters.join("").slice(0, at)].length;
    const end = start + letters.length;
    const rest = [
      { letters: p.letters.slice(0, start), fresh: p.fresh.slice(0, start) },
      { letters: p.letters.slice(end), fresh: p.fresh.slice(end) },
    ].filter((r) => r.letters.length);
    removed.splice(i, 1, ...rest);
    lastRemoval = null;
    return p.fresh.slice(start, end);
  }
  return null;
}

/* ---------- Following the editor ---------- */

/** Text that comes from somewhere else: it only counts if it was written today and is coming back. */
const isForeign = (tr: Transaction) => {
  const ui = tr.getMeta("uiEvent");
  return ui === "paste" || ui === "drop" || !!tr.getMeta("history$") || !!tr.getMeta("preventUpdate");
};

/** Updates the ranges of a chapter with a change. Runs on every keystroke: it only looks at what changed. */
export function trackFresh(docId: string, tr: Transaction, today: string) {
  if (!tr.docChanged) return;
  if (today !== day) reset(today);
  const known = docs.get(docId);
  const entry: FreshDoc = known && known.size === tr.before.content.size ? known : { size: 0, words: 0, ranges: [] };
  const foreign = isForeign(tr);
  const replaced = !!tr.getMeta(REPLACED_META);

  tr.steps.forEach((step, i) => {
    const before = tr.docs[i];
    const after = tr.docs[i + 1] ?? tr.doc;
    const map = step.getMap();
    const old = entry.ranges;
    let next = old.map(([from, to]): FreshRange => [map.map(from, 1), map.map(to, -1)]).filter(([from, to]) => to > from);

    map.forEach((oldFrom, oldTo, newFrom, newTo) => {
      const out = lettersIn(before, oldFrom, oldTo);
      const passage: Passage = { letters: out.map((l) => l.letter), fresh: out.map((l) => covers(old, l.pos)) };
      const come = lettersIn(after, newFrom, newTo);
      const letters = come.map((l) => l.letter);
      next = without(next, newFrom, newTo);

      let fresh: boolean[] | null;
      if (letters.length && letters.join("") === passage.letters.join("")) fresh = passage.fresh; // only its format changed
      else {
        if (foreign) lastRemoval = null; // what undo takes out isn't part of the deletion before or after it
        if (oldTo > oldFrom) remember(docId, passage, oldFrom, oldTo);
        if (newTo > newFrom || foreign) lastRemoval = null;
        if (replaced) fresh = letters.map(() => passage.fresh.length > 0 && passage.fresh.every(Boolean));
        else if (foreign) fresh = letters.length ? recall(letters) : null;
        else { next.push([newFrom, newTo]); return; }
      }
      // Runs of fresh letters, with what's between them
      for (let a = 0; fresh && a < come.length; a++) {
        if (!fresh[a]) continue;
        let b = a;
        while (b + 1 < come.length && fresh[b + 1]) b++;
        next.push([come[a].pos, come[b].pos + come[b].letter.length]);
        a = b;
      }
    });
    entry.ranges = merge(next);
  });

  entry.size = tr.doc.content.size;
  entry.doc = tr.doc;
  docs.set(docId, entry);
}

/** Words to add to (or subtract from) the day since the last time this chapter was counted. */
export function takeWritten(docId: string): { day: string; words: number } {
  const entry = docs.get(docId);
  if (!entry?.doc) return { day, words: 0 };
  const now = freshWords(entry.doc, entry.ranges);
  const words = now - entry.words;
  entry.words = now;
  entry.doc = undefined;
  return { day, words };
}

/** Chapters that were deleted: returns how many of today's words went with them. */
export function forgetFresh(docIds: Iterable<string>, today: string): number {
  let words = 0;
  for (const id of docIds) {
    words += docs.get(id)?.words ?? 0;
    docs.delete(id);
  }
  return today === day ? words : 0;
}

/* ---------- Saving (so closing and reopening the project the same day doesn't lose it) ---------- */

export function freshToSave() {
  const saved: Record<string, Pick<FreshDoc, "size" | "words" | "ranges">> = {};
  for (const [id, { size, words, ranges }] of docs) if (ranges.length) saved[id] = { size, words, ranges };
  return { day, docs: saved };
}

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

/** Starts over with what a project had saved. */
export function loadFresh(raw: string | null | undefined) {
  reset("");
  if (!raw) return;
  try {
    const v = JSON.parse(raw) as Partial<ReturnType<typeof freshToSave>>;
    if (typeof v.day !== "string") return;
    day = v.day;
    for (const [id, d] of Object.entries(v.docs ?? {})) {
      if (!isCount(d?.size) || !isCount(d.words) || !Array.isArray(d.ranges)) continue;
      const ranges = d.ranges.filter((r) => Array.isArray(r) && isCount(r[0]) && isCount(r[1]) && r[1] <= d.size);
      docs.set(id, { size: d.size, words: d.words, ranges: merge(ranges) });
    }
  } catch (err) {
    console.error(err);
  }
}
