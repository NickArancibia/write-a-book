import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { scrollerOf } from "../lib/scroll";

export interface TextRange {
  from: number;
  to: number;
}

/** What counts as the same text when searching */
export interface FindOptions {
  /** Only whole words ("Ana" isn't found in "mañana") */
  wholeWords: boolean;
  /** "el" and "él" are different */
  accents: boolean;
  /** "Casa" and "casa" are different */
  cases: boolean;
}

/** Plain search: everything that looks alike. */
export const LOOSE_FIND: FindOptions = { wholeWords: false, accents: false, cases: false };

const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;

/** Text of a paragraph as it's compared, and where each of its characters is (from the start of the paragraph) */
interface Folded {
  text: string;
  starts: number[];
  ends: number[];
}

const fold = (s: string, options: FindOptions) => {
  const letters = options.accents ? s.normalize("NFC") : s.normalize("NFD").replace(/\p{M}/gu, "");
  return options.cases ? letters : letters.toLocaleLowerCase();
};

/**
 * Paragraphs already prepared, by the options that change them. Nodes never change (an edited paragraph is a new one),
 * so each letter typed in the search only has to look through text that's ready: preparing a whole book is slow.
 */
const prepared = new Map<string, WeakMap<PMNode, Folded>>();

function foldBlock(block: PMNode, options: FindOptions): Folded {
  const key = `${options.accents}|${options.cases}`;
  let cache = prepared.get(key);
  if (!cache) prepared.set(key, (cache = new WeakMap()));
  const known = cache.get(block);
  if (known) return known;
  const out: Folded = { text: "", starts: [], ends: [] };
  block.forEach((child, offset) => {
    // A line break isn't text: nothing matches across it
    if (!child.isText) { out.text += "\n"; out.starts.push(offset); out.ends.push(offset + child.nodeSize); return; }
    let i = 0;
    for (const ch of child.text ?? "") {
      const f = fold(ch, options);
      const start = offset + i;
      for (let k = 0; k < f.length; k++) { out.starts.push(start); out.ends.push(start + ch.length); }
      out.text += f;
      i += ch.length;
    }
  });
  cache.set(block, out);
  return out;
}

/** Searches the document for `query` (ignoring case and accents unless told otherwise). */
export function findTextMatches(doc: PMNode, query: string, options: FindOptions = LOOSE_FIND): TextRange[] {
  const q = fold(query, options);
  if (!q) return [];
  const isWhole = (text: string, start: number, end: number) =>
    !(WORD_CHAR.test(q[0]) && WORD_CHAR.test(text[start - 1] ?? "")) && !(WORD_CHAR.test(q[q.length - 1]) && WORD_CHAR.test(text[end] ?? ""));
  const out: TextRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const { text, starts, ends } = foldBlock(node, options);
    let idx = text.indexOf(q);
    while (idx !== -1) {
      const found = !options.wholeWords || isWhole(text, idx, idx + q.length);
      if (found) out.push({ from: pos + 1 + starts[idx], to: pos + 1 + ends[idx + q.length - 1] });
      idx = text.indexOf(q, idx + (found ? q.length : 1));
    }
    return false;
  });
  return out;
}

interface SearchState {
  query: string;
  options: FindOptions;
  active: number;
  matches: TextRange[];
}

export const searchKey = new PluginKey<SearchState>("find");

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    find: {
      setFindQuery: (query: string, options?: FindOptions) => ReturnType;
      /** Index (within this editor) of the active match, or -1 */
      setFindActive: (index: number) => ReturnType;
    };
  }
}

/** Texts closer than this to the screen (px) have their matches highlighted */
const HIGHLIGHT_NEAR = 600;

const highlight = (doc: PMNode, { matches, active }: SearchState) => DecorationSet.create(
  doc,
  matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === active ? "find-match is-active" : "find-match" })),
);

/** While searching, tells whether the text is near the screen. */
function watchNear(view: EditorView, onChange: (near: boolean) => void) {
  let observer: IntersectionObserver | null = null;
  const update = (searching: boolean) => {
    if (searching === (observer !== null)) return;
    if (!searching) { observer?.disconnect(); observer = null; return; }
    observer = new IntersectionObserver((entries) => onChange(entries[entries.length - 1].isIntersecting),
      { root: scrollerOf(view.dom), rootMargin: `${HIGHLIGHT_NEAR}px 0px` });
    observer.observe(view.dom);
  };
  return { update, destroy: () => observer?.disconnect() };
}

/**
 * Highlights Ctrl+F matches inside the editor. Every match is known, but only those of a text near the screen are drawn:
 * a single letter has tens of thousands in a book, and drawing them all froze the app at every key.
 */
export const FindHighlight = Extension.create({
  name: "find",
  addProseMirrorPlugins() {
    let near = false;
    let drawn: { state: SearchState; doc: PMNode; set: DecorationSet } | null = null;
    return [
      new Plugin<SearchState>({
        key: searchKey,
        state: {
          init: () => ({ query: "", options: LOOSE_FIND, active: -1, matches: [] }),
          apply(tr, prev) {
            const meta = tr.getMeta(searchKey) as Partial<Pick<SearchState, "query" | "options" | "active">> | undefined;
            if (!meta && !tr.docChanged) return prev;
            const query = meta?.query ?? prev.query;
            const active = meta?.active ?? (meta?.query !== undefined ? -1 : prev.active);
            const options = meta?.options ?? prev.options;
            // Going from one match to the next doesn't search again
            const same = !tr.docChanged && query === prev.query && options === prev.options;
            return { query, options, active, matches: same ? prev.matches : findTextMatches(tr.doc, query, options) };
          },
        },
        props: {
          decorations: (state) => {
            const found = searchKey.getState(state);
            if (!near || !found?.matches.length) { drawn = null; return null; }
            if (drawn?.state !== found || drawn.doc !== state.doc) drawn = { state: found, doc: state.doc, set: highlight(state.doc, found) };
            return drawn.set;
          },
        },
        view: (view) => {
          const watch = watchNear(view, (now) => {
            if (near === now || view.isDestroyed) return;
            near = now;
            // Nothing changed: only to have the matches drawn, or taken out
            if (searchKey.getState(view.state)?.matches.length) view.dispatch(view.state.tr.setMeta("addToHistory", false));
          });
          return {
            update: () => watch.update(!!searchKey.getState(view.state)?.query),
            destroy: watch.destroy,
          };
        },
      }),
    ];
  },
  addCommands() {
    return {
      setFindQuery:
        (query, options = LOOSE_FIND) =>
        ({ tr, dispatch }) => {
          if (dispatch) dispatch(tr.setMeta(searchKey, { query, options }).setMeta("addToHistory", false));
          return true;
        },
      setFindActive:
        (index) =>
        ({ tr, dispatch }) => {
          if (dispatch) dispatch(tr.setMeta(searchKey, { active: index }).setMeta("addToHistory", false));
          return true;
        },
    };
  },
});
