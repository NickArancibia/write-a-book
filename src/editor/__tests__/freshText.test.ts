// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { schemaExtensions } from "../extensions";
import { forgetFresh, freshToSave, loadFresh, takeWritten, trackFresh } from "../freshText";
import { replaceMatches } from "../replace";
import { LOOSE_FIND, findTextMatches } from "../search";

const open: Editor[] = [];
let today = "2026-03-10";
let total = 0;

const make = (html: string, id = "a") => {
  const e = new Editor({
    extensions: schemaExtensions,
    content: html,
    parseOptions: { preserveWhitespace: true },
    onTransaction: ({ transaction, appendedTransactions }) => {
      for (const tr of [transaction, ...appendedTransactions]) trackFresh(id, tr, today);
    },
  });
  open.push(e);
  return e;
};
/** The day's count, as the store keeps it */
const count = (id = "a") => (total += takeWritten(id).words);

const end = (e: Editor) => e.state.doc.content.size - 1;
const type = (e: Editor, text: string, at = end(e)) => {
  for (const ch of text) e.view.dispatch(e.state.tr.insertText(ch, at++));
};
const backspace = (e: Editor, times: number) => {
  for (let i = 0; i < times; i++) e.view.dispatch(e.state.tr.delete(end(e) - 1, end(e)));
};
const rangeOf = (e: Editor, text: string) => findTextMatches(e.state.doc, text, LOOSE_FIND)[0];
const remove = (e: Editor, text: string, ui?: string) => {
  const { from, to } = rangeOf(e, text);
  const tr = e.state.tr.delete(from, to);
  e.view.dispatch(ui ? tr.setMeta("uiEvent", ui) : tr);
};
const paste = (e: Editor, text: string, at = end(e)) => e.view.dispatch(e.state.tr.insertText(text, at).setMeta("uiEvent", "paste"));

beforeEach(() => { loadFresh(null); today = "2026-03-10"; total = 0; });
afterEach(() => { for (const e of open.splice(0)) e.destroy(); });

describe("words written today", () => {
  it("writing, deleting and writing the same word again counts once", () => {
    const e = make("<p></p>");
    type(e, "sol");
    expect(count()).toBe(1);
    backspace(e, 3);
    expect(count()).toBe(0);
    type(e, "sol");
    expect(count()).toBe(1);
  });

  it("deleting text from another day doesn't subtract", () => {
    const e = make("<p>one two three four</p>");
    type(e, " five six");
    expect(count()).toBe(2);
    remove(e, "one two three ");
    expect(count()).toBe(2);
    remove(e, "four five"); // one of each
    expect(count()).toBe(1);
  });

  it("yesterday's words are old today", () => {
    const e = make("<p></p>");
    type(e, "one two three");
    expect(count()).toBe(3);
    today = "2026-03-11";
    total = 0;
    backspace(e, 6);
    expect(count()).toBe(0);
    type(e, " four");
    expect(takeWritten("a")).toEqual({ day: "2026-03-11", words: 1 });
  });

  it("fixing an old word doesn't count", () => {
    const e = make("<p>the hause</p>");
    const { from } = rangeOf(e, "hause");
    e.view.dispatch(e.state.tr.insertText("o", from + 1, from + 2));
    expect(count()).toBe(0);
  });

  it("splitting, joining and formatting don't change it", () => {
    const e = make("<p>old </p>");
    type(e, "one two");
    e.view.dispatch(e.state.tr.split(rangeOf(e, "two").from));
    expect(count()).toBe(2);
    e.chain().selectAll().toggleBold().run();
    e.chain().toggleHeading({ level: 2 }).run();
    expect(count()).toBe(2);
  });
});

describe("text that comes and goes", () => {
  it("pasted text doesn't count, and deleting it doesn't subtract", () => {
    const e = make("<p></p>");
    type(e, "one two ");
    paste(e, "from somewhere else");
    expect(count()).toBe(2);
    remove(e, "somewhere else");
    expect(count()).toBe(2);
  });

  it("pasting in the middle of today's text", () => {
    const e = make("<p></p>");
    type(e, "one two");
    paste(e, "pasted words ", 5);
    expect(count()).toBe(2);
  });

  it("cutting and pasting keeps the words, even in another chapter, once", () => {
    const a = make("<p>old </p>");
    const b = make("<p>other </p>", "b");
    type(a, "one two three");
    expect(count()).toBe(3);
    remove(a, "two three", "cut");
    expect(count()).toBe(1);
    paste(b, "two three");
    expect(count("b")).toBe(3);
    paste(b, " two three");
    expect(count("b")).toBe(3);
  });

  it("undoing a deletion brings back what there was", () => {
    const e = make("<p>old words </p>");
    type(e, "one two");
    expect(count()).toBe(2);
    remove(e, "words one");
    expect(count()).toBe(1);
    e.commands.undo();
    expect(e.state.doc.textContent).toBe("old words one two");
    expect(count()).toBe(2);
  });

  it("undoing a paste isn't mixed up with the next deletion", () => {
    const e = make("<p>old </p>");
    type(e, "one two");
    expect(count()).toBe(2);
    e.view.dispatch(closeHistory(e.state.tr));
    paste(e, "one two");
    e.commands.undo();
    expect(e.state.doc.textContent).toBe("old one two");
    e.view.dispatch(closeHistory(e.state.tr));
    backspace(e, 3);
    expect(count()).toBe(1);
    e.commands.undo();
    expect(e.state.doc.textContent).toBe("old one two");
    expect(count()).toBe(2);
  });

  it("undoing and redoing letter by letter", () => {
    const e = make("<p>old </p>");
    type(e, "one two");
    count();
    e.view.dispatch(e.state.tr.setSelection(TextSelection.atEnd(e.state.doc)).setMeta("addToHistory", false));
    backspace(e, 7);
    expect(count()).toBe(0);
    while (e.can().undo()) e.commands.undo();
    expect(e.state.doc.textContent).toBe("old ");
    while (e.can().redo()) e.commands.redo();
    expect(count()).toBe(0);
    type(e, "sun");
    e.commands.undo();
    e.commands.redo();
    expect(count()).toBe(e.state.doc.textContent.includes("sun") ? 1 : 0);
  });

  it("replaced words are as new as the ones they replace", () => {
    const e = make("<p>cat </p>");
    type(e, "cat dog");
    expect(count()).toBe(2);
    replaceMatches(e, findTextMatches(e.state.doc, "cat", LOOSE_FIND), "bird", true);
    expect(e.state.doc.textContent).toBe("bird bird dog");
    expect(count()).toBe(2);
  });
});

describe("keeping it", () => {
  it("survives closing and opening the project", () => {
    const e = make("<p>old </p>");
    type(e, "one two");
    expect(count()).toBe(2);
    const saved = JSON.stringify(freshToSave());
    loadFresh(saved);
    const again = make(e.getHTML());
    backspace(again, 3);
    expect(count()).toBe(1);
  });

  it("if the text changed elsewhere, nothing is subtracted", () => {
    const e = make("<p>old </p>");
    type(e, "one two");
    expect(count()).toBe(2);
    loadFresh(JSON.stringify(freshToSave()));
    const other = make("<p>something else was written here</p>");
    backspace(other, 4);
    expect(count()).toBe(2);
  });

  it("deleting a chapter takes today's words", () => {
    const e = make("<p>old </p>");
    type(e, "one two");
    count();
    expect(forgetFresh(["a"], today)).toBe(2);
    expect(forgetFresh(["a"], today)).toBe(0);
  });

  it("tolerates garbage", () => {
    loadFresh("not json {");
    loadFresh(JSON.stringify({ day: "2026-03-10", docs: { a: { size: -1 }, b: null, c: { size: 5, words: 1, ranges: [[9, 20], "x"] } } }));
    expect(freshToSave().docs).toEqual({});
  });
});
