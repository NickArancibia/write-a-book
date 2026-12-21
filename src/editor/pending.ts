import { Mark, mergeAttributes, type JSONContent } from "@tiptap/core";
import { TextMark, collectMarked, markIdsInSelection, newMarkId, removeMarksById, type MarkedText } from "./markedText";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pending: {
      /** Marks the selection as pending, or removes the mark if it already is */
      togglePending: () => ReturnType;
      /** Removes the pending mark with that id across the whole document */
      removePending: (id: string) => ReturnType;
    };
  }
}

/** "Pendiente" (pending) mark: underlined in the text, with an id so it can be resolved from outside. */
export const Pending = Mark.create({
  name: TextMark.Pending,
  inclusive: false,
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-pending"),
        renderHTML: (attrs) => ({ "data-pending": attrs.id }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-pending]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "pending-mark" }), 0];
  },
  addCommands() {
    return {
      togglePending:
        () =>
        ({ state, tr }) => {
          // If the selection touches any pending item, it's removed ENTIRELY (all its parts):
          // a contiguous underline is a single thing. If it touches none, a new one is created.
          const ids = markIdsInSelection(state, TextMark.Pending);
          if (ids.size) return removeMarksById(state.doc, tr, TextMark.Pending, ids);
          if (state.selection.empty) return false;
          tr.addMark(state.selection.from, state.selection.to, state.schema.marks.pending.create({ id: newMarkId() }));
          return true;
        },
      removePending:
        (id) =>
        ({ state, tr }) => removeMarksById(state.doc, tr, TextMark.Pending, new Set([id])),
    };
  },
  addKeyboardShortcuts() {
    return { "Mod-Shift-p": () => this.editor.commands.togglePending() };
  },
});

/* ---------- Utilities over the stored JSON (no mounted editor) ---------- */

export type PendingInfo = Omit<MarkedText, "attrs">;

/** Lists a document's pending items in order of appearance. */
export function collectPending(doc: JSONContent | null | undefined): PendingInfo[] {
  return collectMarked(doc, TextMark.Pending).map(({ id, text, before, after }) => ({ id, text, before, after }));
}

/** Returns a copy of the document without the pending mark `id` (the text stays). */
export function removePendingFromJSON(doc: JSONContent, id: string): JSONContent {
  const copy: JSONContent = { ...doc };
  if (doc.marks) {
    const marks = doc.marks.filter((m) => !(m.type === TextMark.Pending && m.attrs?.id === id));
    if (marks.length) copy.marks = marks;
    else delete copy.marks;
  }
  if (doc.content) copy.content = doc.content.map((c) => removePendingFromJSON(c, id));
  return copy;
}
