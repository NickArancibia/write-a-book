import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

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

/** Searches the document for `query` (ignoring case and accents unless told otherwise). */
export function findTextMatches(doc: PMNode, query: string, options: FindOptions = LOOSE_FIND): TextRange[] {
  const comparable = (s: string) => {
    const letters = options.accents ? s.normalize("NFC") : s.normalize("NFD").replace(/\p{M}/gu, "");
    return options.cases ? letters : letters.toLocaleLowerCase();
  };
  const q = comparable(query);
  if (!q) return [];
  const isWhole = (text: string, start: number, end: number) =>
    !(WORD_CHAR.test(q[0]) && WORD_CHAR.test(text[start - 1] ?? "")) && !(WORD_CHAR.test(q[q.length - 1]) && WORD_CHAR.test(text[end] ?? ""));
  const out: TextRange[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = "";
    const starts: number[] = []; // position where the original character of each `text` character starts
    const ends: number[] = []; // position where it ends
    node.forEach((child, offset) => {
      // A line break isn't text: nothing matches across it
      if (!child.isText) { text += "\n"; starts.push(pos + 1 + offset); ends.push(pos + 1 + offset + child.nodeSize); return; }
      let i = 0;
      for (const ch of child.text ?? "") {
        const f = comparable(ch);
        const start = pos + 1 + offset + i;
        for (let k = 0; k < f.length; k++) { starts.push(start); ends.push(start + ch.length); }
        text += f;
        i += ch.length;
      }
    });
    let idx = text.indexOf(q);
    while (idx !== -1) {
      const found = !options.wholeWords || isWhole(text, idx, idx + q.length);
      if (found) out.push({ from: starts[idx], to: ends[idx + q.length - 1] });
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
  decorations: DecorationSet;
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

function build(doc: PMNode, query: string, options: FindOptions, active: number): SearchState {
  const matches = findTextMatches(doc, query, options);
  const decorations = DecorationSet.create(
    doc,
    matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === active ? "find-match is-active" : "find-match" })),
  );
  return { query, options, active, matches, decorations };
}

/** Highlights Ctrl+F matches inside the editor. */
export const FindHighlight = Extension.create({
  name: "find",
  addProseMirrorPlugins() {
    return [
      new Plugin<SearchState>({
        key: searchKey,
        state: {
          init: (_, { doc }) => build(doc, "", LOOSE_FIND, -1),
          apply(tr, prev) {
            const meta = tr.getMeta(searchKey) as Partial<Pick<SearchState, "query" | "options" | "active">> | undefined;
            if (!meta && !tr.docChanged) return prev;
            const query = meta?.query ?? prev.query;
            const active = meta?.active ?? (meta?.query !== undefined ? -1 : prev.active);
            return build(tr.doc, query, meta?.options ?? prev.options, active);
          },
        },
        props: {
          decorations: (state) => searchKey.getState(state)?.decorations,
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
