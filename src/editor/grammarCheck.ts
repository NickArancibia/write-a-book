import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { EditorState } from "@tiptap/pm/state";
import { unfinishedFrom, type GrammarMatch } from "../model/grammar";
import { grammar } from "./grammarClient";

/** Typing pause before checking (longer than the spellchecker's: every check goes over the internet) */
const CHECK_DELAY_MS = 1500;
/** Moving the cursor only redraws what's already known */
const REDRAW_DELAY_MS = 400;

const grammarKey = new PluginKey<DecorationSet>("grammar");

/** Menu request on right-clicking a marked passage */
export interface GrammarMenuRequest {
  x: number;
  y: number;
  match: GrammarMatch;
  /** In the document */
  from: number;
  to: number;
  text: string;
}

export interface GrammarStorage {
  onMenu: ((req: GrammarMenuRequest) => void) | null;
}

interface Block { text: string; pos: number }

/** Paragraphs with their text, such that character `i` is at document position `pos + i`. */
function blocksOf(doc: PMNode): Block[] {
  const out: Block[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = "";
    node.forEach((child) => { text += child.isText ? child.text! : "\n".repeat(child.nodeSize); });
    out.push({ text, pos: pos + 1 });
    return false;
  });
  return out;
}

/**
 * Grammar check: underlines the passages that may be wrong (`.grammar-error`) and, on right-clicking one, asks whoever
 * renders the editor to show the suggestions (`storage.onMenu`). Only the text being written in is sent.
 */
export const GrammarCheck = Extension.create<object, GrammarStorage>({
  name: "grammar",

  addStorage() {
    return { onMenu: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    let checker: Checker | null = null;
    return [
      new Plugin<DecorationSet>({
        key: grammarKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const next = tr.getMeta(grammarKey) as DecorationSet | undefined;
            if (next) return next;
            if (!tr.docChanged) return set;
            // What was just changed loses its mark right away; the check puts it back if it's still wrong
            let mapped = set.map(tr.mapping, tr.doc);
            tr.mapping.maps.forEach((map, i) => map.forEach((_from, _to, start, end) => {
              const after = tr.mapping.slice(i + 1);
              mapped = mapped.remove(mapped.find(after.map(start, -1), after.map(end, 1)));
            }));
            return mapped;
          },
        },
        props: {
          decorations: (state) => grammarKey.getState(state),
          handleDOMEvents: {
            focus: () => { checker?.schedule(REDRAW_DELAY_MS); return false; },
            contextmenu(view, event) {
              const at = storage.onMenu && view.posAtCoords({ left: event.clientX, top: event.clientY });
              const mark = at && grammarKey.getState(view.state)?.find(at.pos, at.pos)[0];
              if (!mark) return false;
              event.preventDefault();
              const { from, to } = mark;
              storage.onMenu!({ x: event.clientX, y: event.clientY, match: mark.spec.match as GrammarMatch, from, to, text: view.state.doc.textBetween(from, to) });
              return true;
            },
          },
        },
        view: (view) => (checker = new Checker(view)),
      }),
    ];
  },
});

class Checker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** The text changed and hasn't been checked since: moving the cursor doesn't bring the check forward */
  private typing = false;
  private disposed = false;
  private unsubscribe: () => void;

  constructor(private view: EditorView) {
    this.unsubscribe = grammar.subscribe(() => { if (!this.typing) this.schedule(0); });
    this.schedule(0);
  }

  update(view: EditorView, prev: EditorState) {
    this.view = view;
    if (view.state.doc !== prev.doc) {
      this.typing = true;
      this.schedule(CHECK_DELAY_MS);
    } else if (!this.typing && !view.state.selection.eq(prev.selection)) this.schedule(REDRAW_DELAY_MS);
  }

  destroy() {
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    this.unsubscribe();
  }

  schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; this.typing = false; this.run(); }, ms);
  }

  private run() {
    if (this.disposed) return;
    const { view } = this;
    const { state } = view;
    const current = grammarKey.getState(state) ?? DecorationSet.empty;
    if (!grammar.enabled()) {
      if (current !== DecorationSet.empty) this.publish(DecorationSet.empty);
      return;
    }
    const cursor = state.selection.empty && view.hasFocus() ? state.selection.head : -1;
    const marks: { from: number; to: number; match: GrammarMatch }[] = [];
    const missing: Block[] = [];
    for (const block of blocksOf(state.doc)) {
      if (!/\S\s+\S/.test(block.text)) continue; // less than two words
      const matches = grammar.matches(block.text);
      if (!matches) {
        missing.push(block);
        // Until the answer arrives, what was marked in the rest of the paragraph stays
        for (const d of current.find(block.pos, block.pos + block.text.length)) marks.push({ from: d.from, to: d.to, match: d.spec.match as GrammarMatch });
        continue;
      }
      const inBlock = cursor >= block.pos && cursor <= block.pos + block.text.length;
      const unfinished = inBlock ? unfinishedFrom(block.text, cursor - block.pos) : null;
      for (const match of matches) {
        if (unfinished !== null && match.to > unfinished) continue;
        marks.push({ from: block.pos + match.from, to: block.pos + match.to, match });
      }
    }
    if (missing.length && view.hasFocus()) {
      const distance = (b: Block) => Math.abs(b.pos - state.selection.head);
      grammar.request(missing.sort((a, b) => distance(a) - distance(b)).map((b) => b.text));
    }
    const old = current.find().sort((a, b) => a.from - b.from);
    marks.sort((a, b) => a.from - b.from);
    const same = old.length === marks.length && old.every((d, i) => d.from === marks[i].from && d.to === marks[i].to && d.spec.match === marks[i].match);
    if (same) return;
    this.publish(DecorationSet.create(state.doc, marks.map((m) => Decoration.inline(m.from, m.to, { class: "grammar-error" }, { match: m.match }))));
  }

  private publish(set: DecorationSet) {
    this.view.dispatch(this.view.state.tr.setMeta(grammarKey, set).setMeta("addToHistory", false));
  }
}
