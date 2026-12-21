// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import { collectComments } from "../comments";
import { schemaExtensions } from "../extensions";
import { collectPending } from "../pending";
import { matchCase, matchesToReplace, replaceMatches } from "../replace";
import { LOOSE_FIND, findTextMatches, type FindOptions } from "../search";

let editor: Editor;
afterEach(() => editor?.destroy());
const make = (html: string) => (editor = new Editor({ extensions: schemaExtensions, content: html }));

const found = (html: string, query: string, options: Partial<FindOptions>) => {
  const { doc } = make(html).state;
  const out = findTextMatches(doc, query, { ...LOOSE_FIND, ...options }).map((m) => doc.textBetween(m.from, m.to));
  editor.destroy();
  return out;
};
const replaceAll = (e: Editor, query: string, text: string, options: Partial<FindOptions> = {}) => {
  const o = { ...LOOSE_FIND, ...options };
  replaceMatches(e, findTextMatches(e.state.doc, query, o), text, o.cases);
};

describe("search options", () => {
  it("whole words", () => {
    expect(found("<p>Ana vino mañana. ¡ana! Anabel</p>", "ana", {})).toEqual(["Ana", "aña", "ana", "Ana"]);
    expect(found("<p>Ana vino mañana. ¡ana! Anabel</p>", "ana", { wholeWords: true })).toEqual(["Ana", "ana"]);
    // A query with punctuation at the edges only looks at its letters
    expect(found("<p>—Sí —dijo</p>", "—dijo", { wholeWords: true })).toEqual(["—dijo"]);
  });

  it("accents and case", () => {
    expect(found("<p>El faro y él</p>", "el", { accents: true })).toEqual(["El"]);
    expect(found("<p>El faro y el mar</p>", "el", { cases: true })).toEqual(["el"]);
  });

  it("doesn't match across a line break", () => {
    expect(found("<p>one<br>two</p>", "onetwo", {})).toEqual([]);
    expect(found("<p>one<br>two</p>", "two", { wholeWords: true })).toEqual(["two"]);
  });
});

describe("replace", () => {
  it("follows the capitals of what it replaces", () => {
    expect(matchCase("casa", "hogar")).toBe("hogar");
    expect(matchCase("Casa", "hogar")).toBe("Hogar");
    expect(matchCase("CASA", "hogar")).toBe("HOGAR");
    expect(matchCase("ana", "Eva")).toBe("Eva");
    expect(matchCase("Casa", "")).toBe("");
  });

  it("replaces every match, whatever the new length, in one undo step", () => {
    const e = make("<p>Casa y casa</p><p>la casa</p>");
    replaceAll(e, "casa", "cabaña");
    expect(e.getText({ blockSeparator: "|" })).toBe("Cabaña y cabaña|la cabaña");
    e.commands.undo();
    expect(e.getText({ blockSeparator: "|" })).toBe("Casa y casa|la casa");
  });

  it("leaves alone what already says the replacement", () => {
    const { doc } = make("<p>Ana María y Ana</p>").state;
    const from = (query: string, text: string) => matchesToReplace(doc, query, text, LOOSE_FIND).map((m) => m.from);
    expect(from("ana", "Ana María")).toEqual([13]);
    // Only fixing the capitals is a change too
    expect(from("ana", "ANA")).toEqual([1, 13]);
    expect(from("ana", "")).toEqual([1, 13]);
  });

  it("replacing with nothing removes it; exact case writes it as typed", () => {
    const e = make("<p>uno Dos tres</p>");
    replaceAll(e, " dos", "");
    expect(e.getText()).toBe("uno tres");
    replaceAll(e, "uno", "UNA", { cases: true });
    expect(e.getText()).toBe("UNA tres");
  });

  it("keeps the formatting, and the reminders even if they were only on that word", () => {
    const e = make('<p>el <em>faro</em>, <span data-pending="p">puerto</span> y <span data-comment="c" data-comment-text="Check">muelle</span></p>');
    replaceAll(e, "faro", "molino");
    replaceAll(e, "puerto", "pueblo");
    replaceAll(e, "y muelle", "o dique");
    expect(e.getHTML()).toContain("<em>molino</em>");
    expect(collectPending(e.getJSON()).map((p) => p.text)).toEqual(["pueblo"]);
    expect(collectComments(e.getJSON())).toEqual([{ id: "c", passage: "o dique", comment: "Check" }]);
  });
});
