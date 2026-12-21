import { Extension, Mark, mergeAttributes, type JSONContent } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import {
  TextMark, collectMarked, createMarkScanner, forEachMarked, markIdsInSelection, markRange, newMarkId, removeMarksById,
} from "./markedText";

/**
 * A comment the writer leaves on a passage of a chapter. It's a mark that carries its own text, so it moves, is copied
 * and is undone along with the passage. It isn't part of the book: the reading view and the exports leave it out.
 */
export const CommentMark = Mark.create({
  name: TextMark.Comment,
  inclusive: false,
  // Two comments can share some text
  excludes: "",
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-comment"),
        renderHTML: (attrs) => ({ "data-comment": attrs.id }),
      },
      text: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-comment-text") ?? "",
        renderHTML: (attrs) => ({ "data-comment-text": attrs.text }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-comment]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { class: "comment-mark" }), 0];
  },
});

/** The comment being shown next to the text */
export interface OpenComment {
  /** null = a new one, not saved yet */
  id: string | null;
  from: number;
  to: number;
  /** Whether to start typing in it right away */
  editing: boolean;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    comments: {
      /** Opens the comment at the cursor or, if there's none, a new one on the selection (or the paragraph) */
      startComment: () => ReturnType;
      openComment: (id: string) => ReturnType;
      closeComment: () => ReturnType;
      /** Saves the open comment (new or not) with that text, and closes it */
      saveComment: (text: string) => ReturnType;
      removeComment: (id: string) => ReturnType;
    };
  }
}

const commentKey = new PluginKey<OpenComment | null>("comments");

export const openCommentOf = (state: EditorState): OpenComment | null => commentKey.getState(state) ?? null;

/** Text of a comment ("" if it isn't in the document). */
export function commentText(doc: PMNode, id: string): string {
  let text = "";
  forEachMarked(doc, TextMark.Comment, new Set([id]), (mark) => { text = mark.attrs.text as string; });
  return text;
}

/** What a new comment would be about: the selection or, without one, the cursor's paragraph. Null if there's no text. */
function passageAt({ doc, selection }: EditorState): { from: number; to: number } | null {
  const { $from, empty } = selection;
  const from = empty ? $from.start() : selection.from;
  const to = empty ? $from.end() : selection.to;
  return doc.textBetween(from, to, " ").trim() ? { from, to } : null;
}

/** Comments in the chapters' editor: shows the open one's passage, opens them on click. The card is in CommentCard.tsx. */
export const Comments = Extension.create({
  name: "comments",

  addCommands() {
    return {
      startComment:
        () =>
        ({ state, tr }) => {
          const [current] = state.selection.empty ? markIdsInSelection(state, TextMark.Comment) : [];
          const range = current ? markRange(state.doc, TextMark.Comment, current) : passageAt(state);
          if (!range) return false;
          tr.setMeta(commentKey, { open: { id: current ?? null, ...range, editing: true } });
          return true;
        },
      openComment:
        (id) =>
        ({ state, tr }) => {
          const range = markRange(state.doc, TextMark.Comment, id);
          if (!range) return false;
          tr.setMeta(commentKey, { open: { id, ...range, editing: false } });
          return true;
        },
      closeComment:
        () =>
        ({ tr }) => {
          tr.setMeta(commentKey, { open: null });
          return true;
        },
      saveComment:
        (text) =>
        ({ state, tr }) => {
          const open = openCommentOf(state);
          if (!open) return false;
          const type = state.schema.marks.comment;
          if (open.id === null) {
            tr.addMark(open.from, open.to, type.create({ id: newMarkId(), text }));
          } else {
            forEachMarked(state.doc, TextMark.Comment, new Set([open.id]), (mark, from, to) => {
              tr.removeMark(from, to, mark).addMark(from, to, type.create({ ...mark.attrs, text }));
            });
          }
          tr.setMeta(commentKey, { open: null });
          return true;
        },
      removeComment:
        (id) =>
        ({ state, tr }) => {
          tr.setMeta(commentKey, { open: null });
          return removeMarksById(state.doc, tr, TextMark.Comment, new Set([id]));
        },
    };
  },

  addKeyboardShortcuts() {
    return { "Mod-Shift-m": () => this.editor.commands.startComment() };
  },

  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin<OpenComment | null>({
        key: commentKey,
        state: {
          init: () => null,
          apply(tr, prev) {
            const meta = tr.getMeta(commentKey) as { open: OpenComment | null } | undefined;
            if (meta) return meta.open;
            if (!prev || !tr.docChanged) return prev;
            // Writing in the text puts a comment away; one not saved yet stays with its passage
            if (prev.id !== null) return null;
            const from = tr.mapping.map(prev.from, 1);
            const to = tr.mapping.map(prev.to, -1);
            return from < to ? { ...prev, from, to } : null;
          },
        },
        props: {
          decorations(state) {
            const open = openCommentOf(state);
            return open && DecorationSet.create(state.doc, [Decoration.inline(open.from, open.to, { class: "comment-open" })]);
          },
          handleClick(_, __, event) {
            const id = (event.target as HTMLElement).closest?.<HTMLElement>("[data-comment]")?.dataset.comment;
            if (id && event.button === 0 && !event.shiftKey) editor.commands.openComment(id);
            return false; // the cursor goes there as usual
          },
        },
      }),
    ];
  },
});

/* ---------- Over the stored JSON (no mounted editor) ---------- */

export interface CommentInfo {
  id: string;
  /** Text it's about */
  passage: string;
  comment: string;
}

/** Lists a document's comments in order of appearance. */
export function collectComments(doc: JSONContent | null | undefined): CommentInfo[] {
  return collectMarked(doc, TextMark.Comment).map(({ id, text, attrs }) => ({ id, passage: text, comment: String(attrs.text ?? "") }));
}

/** Comments of a stored text. */
export const commentsIn = createMarkScanner(TextMark.Comment, collectComments);
