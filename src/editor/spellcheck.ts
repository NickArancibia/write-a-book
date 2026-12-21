import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { spell } from "./spellClient";
import { tokenize } from "./spellWords";

/** Typing pause before checking (the whole text is checked: a long chapter takes a few ms) */
const CHECK_DELAY_MS = 450;

const spellKey = new PluginKey<DecorationSet>("spellcheck");

/** Menu request on right-clicking a marked word (or one added to the dictionary) */
export interface SpellMenuRequest {
  x: number;
  y: number;
  word: string;
  from: number;
  to: number;
  /** true = misspelled · false = it's in the custom dictionary */
  wrong: boolean;
}

export interface SpellcheckStorage {
  onMenu: ((req: SpellMenuRequest) => void) | null;
}

interface DocToken { word: string; from: number; to: number }

/** Document words with their position. Non-text inline nodes (line breaks) count as a separator. */
function docTokens(doc: PMNode): DocToken[] {
  const out: DocToken[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    out.push(...blockTokens(node, pos));
    return false;
  });
  return out;
}

function blockTokens(block: PMNode, pos: number): DocToken[] {
  let text = "";
  block.forEach((child) => { text += child.isText ? child.text! : "\n".repeat(child.nodeSize); });
  return tokenize(text).map((t) => ({ word: t.word, from: pos + 1 + t.start, to: pos + 1 + t.end }));
}

/** Word at a document position */
function tokenAt(doc: PMNode, pos: number): DocToken | null {
  const $pos = doc.resolve(pos);
  if (!$pos.parent.isTextblock) return null;
  return blockTokens($pos.parent, $pos.before()).find((t) => t.from <= pos && pos <= t.to) ?? null;
}

/**
 * Spellchecker: underlines misspelled words (`.spell-error`) and, on right-clicking one,
 * asks whoever renders the editor to show the suggestions menu (`storage.onMenu`).
 */
export const Spellcheck = Extension.create<object, SpellcheckStorage>({
  name: "spellcheck",

  addStorage() {
    return { onMenu: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin<DecorationSet>({
        key: spellKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const next = tr.getMeta(spellKey) as DecorationSet | undefined;
            if (next) return next;
            if (!tr.docChanged) return set;
            const mapped = set.map(tr.mapping, tr.doc);
            // The word being corrected loses its underline right away; the check puts it back if it's still wrong
            const { from, to } = tr.selection;
            const touched = mapped.find(from, to);
            return touched.length ? mapped.remove(touched) : mapped;
          },
        },
        props: {
          decorations: (state) => spellKey.getState(state),
          handleDOMEvents: {
            contextmenu(view, event) {
              if (!storage.onMenu || !spell.enabled()) return false;
              const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
              if (!hit) return false;
              const token = tokenAt(view.state.doc, hit.pos);
              if (!token) return false;
              const wrong = spell.status(token.word) === true;
              if (!wrong && !spell.inDictionary(token.word)) return false;
              event.preventDefault();
              storage.onMenu({ x: event.clientX, y: event.clientY, word: token.word, from: token.from, to: token.to, wrong });
              return true;
            },
          },
        },
        view: (view) => new Checker(view),
      }),
    ];
  },
});

class Checker {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private unsubscribe: () => void;

  constructor(private view: EditorView) {
    this.unsubscribe = spell.subscribe(() => this.schedule(0));
    this.schedule(0);
  }

  update(view: EditorView, prev: { doc: PMNode; selection: unknown }) {
    this.view = view;
    if (view.state.doc !== prev.doc || !view.state.selection.eq(prev.selection as typeof view.state.selection)) {
      this.schedule(CHECK_DELAY_MS);
    }
  }

  destroy() {
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    this.unsubscribe();
  }

  private schedule(ms: number) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.timer = null; void this.run(); }, ms);
  }

  private async run() {
    const { state } = this.view;
    const current = spellKey.getState(state) ?? DecorationSet.empty;
    if (!spell.enabled()) {
      if (current !== DecorationSet.empty) this.publish(DecorationSet.empty);
      return;
    }
    const tokens = docTokens(state.doc);
    const unknown = [...new Set(tokens.filter((t) => spell.status(t.word) === undefined).map((t) => t.word))];
    if (unknown.length) {
      await spell.check(unknown);
      // The text may have changed meanwhile: start over with the current one
      if (!this.disposed && !this.timer) this.schedule(0);
      return;
    }
    // The word being typed (cursor right at its end) isn't marked until it's finished
    const sel = state.selection;
    const typing = sel.empty ? sel.head : -1;
    const errors = tokens.filter((t) => t.to !== typing && spell.status(t.word) === true);
    const old = current.find().sort((a, b) => a.from - b.from);
    const same = old.length === errors.length && old.every((d, i) => d.from === errors[i].from && d.to === errors[i].to);
    if (same) return;
    this.publish(DecorationSet.create(state.doc, errors.map((t) => Decoration.inline(t.from, t.to, { class: "spell-error" }))));
  }

  private publish(set: DecorationSet) {
    if (this.disposed) return;
    this.view.dispatch(this.view.state.tr.setMeta(spellKey, set).setMeta("addToHistory", false));
  }
}
