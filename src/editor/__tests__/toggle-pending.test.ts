// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { schemaExtensions } from "../extensions";
import { collectPending } from "../pending";

let editor: Editor;
afterEach(() => editor?.destroy());

const make = (html: string) => {
  editor = new Editor({ extensions: schemaExtensions, content: html });
  return editor;
};
/** Positions of the text `needle` within the document */
const range = (e: Editor, needle: string) => {
  let out = { from: 0, to: 0 };
  e.state.doc.descendants((n, pos) => {
    const i = n.isText ? (n.text ?? "").indexOf(needle) : -1;
    if (i >= 0 && !out.to) out = { from: pos + i, to: pos + i + needle.length };
  });
  return out;
};

describe("togglePending", () => {
  it("removing over one part removes the whole pending item", () => {
    const e = make('<p>Antes <span data-pending="a1">hola todo bien</span> después</p>');
    e.commands.setTextSelection(range(e, "hol"));
    e.commands.togglePending();
    expect(collectPending(e.getJSON())).toEqual([]);
    expect(e.getText()).toBe("Antes hola todo bien después");
  });

  it("removes all parts even when split by other formatting or a paragraph", () => {
    const e = make('<p><span data-pending="x">uno <strong>dos</strong></span></p><p><span data-pending="x">tres</span> y <span data-pending="y">otro</span></p>');
    e.commands.setTextSelection(range(e, "tre"));
    e.commands.togglePending();
    expect(collectPending(e.getJSON()).map((p) => p.id)).toEqual(["y"]);
  });

  it("also removes it with the cursor inside (no selection)", () => {
    const e = make('<p>a <span data-pending="z">pensar</span> b</p>');
    e.commands.setTextSelection(range(e, "pen").to);
    e.commands.togglePending();
    expect(collectPending(e.getJSON())).toEqual([]);
  });

  it("on unmarked text creates a new one, distinct from the existing ones", () => {
    const e = make('<p><span data-pending="a">primero</span> segundo</p>');
    e.commands.setTextSelection(range(e, "segundo"));
    e.commands.togglePending();
    const list = collectPending(e.getJSON());
    expect(list.map((p) => p.text)).toEqual(["primero", "segundo"]);
    expect(new Set(list.map((p) => p.id)).size).toBe(2);
  });
});
