// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { schemaExtensions } from "../extensions";
import { Comments, collectComments, commentText, commentsIn, openCommentOf } from "../comments";

let editor: Editor;
afterEach(() => editor?.destroy());

const make = (html: string) => {
  editor = new Editor({ extensions: [...schemaExtensions, Comments], content: html });
  return editor;
};
const range = (e: Editor, needle: string) => {
  let out = { from: 0, to: 0 };
  e.state.doc.descendants((n, pos) => {
    const i = n.isText ? (n.text ?? "").indexOf(needle) : -1;
    if (i >= 0 && !out.to) out = { from: pos + i, to: pos + i + needle.length };
  });
  return out;
};
const comment = (e: Editor, needle: string, text: string) => {
  e.commands.setTextSelection(range(e, needle));
  e.commands.startComment();
  e.commands.saveComment(text);
};
const list = (e: Editor) => collectComments(e.getJSON()).map((c) => [c.passage, c.comment]);

describe("comments", () => {
  it("leaves one on the selection, in a single undo step, without touching the text", () => {
    const e = make("<p>The tower was very tall.</p>");
    comment(e, "very tall", "How tall?");
    expect(list(e)).toEqual([["very tall", "How tall?"]]);
    expect(e.getText()).toBe("The tower was very tall.");
    expect(openCommentOf(e.state)).toBeNull();
    e.commands.undo();
    expect(list(e)).toEqual([]);
  });

  it("without a selection, it's about the whole paragraph; an empty one can't have any", () => {
    const e = make("<p>First one.</p><p></p>");
    e.commands.setTextSelection(3);
    e.commands.startComment();
    e.commands.saveComment("Rewrite");
    expect(list(e)).toEqual([["First one.", "Rewrite"]]);
    e.commands.setTextSelection(e.state.doc.content.size - 1);
    expect(e.commands.startComment()).toBe(false);
  });

  it("doesn't leave a trace if it's closed without saving", () => {
    const e = make("<p>One two</p>");
    e.commands.setTextSelection(range(e, "two"));
    e.commands.startComment();
    e.commands.closeComment();
    expect(list(e)).toEqual([]);
  });

  it("two comments can share text; removing one leaves the other", () => {
    const e = make("<p>one two three</p>");
    comment(e, "one two", "A");
    comment(e, "two", "B");
    expect(list(e)).toEqual([["one two", "A"], ["two", "B"]]);
    e.commands.removeComment(collectComments(e.getJSON())[0].id);
    expect(list(e)).toEqual([["two", "B"]]);
  });

  it("with the cursor in one, opens it; saving changes its text across paragraphs and formatting", () => {
    const e = make("<p>one <strong>two</strong></p><p>three</p>");
    e.commands.setTextSelection({ from: 1, to: e.state.doc.content.size - 1 });
    e.commands.startComment();
    e.commands.saveComment("Old");
    const [{ id }] = collectComments(e.getJSON());
    e.commands.setTextSelection(range(e, "three").from + 2);
    e.commands.startComment();
    expect(openCommentOf(e.state)).toMatchObject({ id, editing: true });
    e.commands.saveComment("New");
    expect(commentText(e.state.doc, id)).toBe("New");
    expect(list(e)).toEqual([["one two three", "New"]]);
  });

  it("a new one stays on its passage if the text changes meanwhile; an existing one is put away", () => {
    const e = make("<p>one two</p>");
    e.commands.setTextSelection(range(e, "two"));
    e.commands.startComment();
    e.commands.insertContentAt(1, "zero ");
    e.commands.saveComment("Here");
    expect(list(e)).toEqual([["two", "Here"]]);
    e.commands.openComment(collectComments(e.getJSON())[0].id);
    e.commands.insertContentAt(1, "x");
    expect(openCommentOf(e.state)).toBeNull();
  });

  it("survives saving and HTML (copy and paste)", () => {
    const e = make("<p>one two</p>");
    comment(e, "two", 'With "quotes" & <signs>');
    const again = new Editor({ extensions: schemaExtensions, content: e.getHTML() });
    expect(again.getJSON()).toEqual(e.getJSON());
    again.destroy();
    expect(commentsIn(JSON.stringify(e.getJSON())).map((c) => c.comment)).toEqual(['With "quotes" & <signs>']);
    expect(commentsIn("")).toEqual([]);
  });
});
