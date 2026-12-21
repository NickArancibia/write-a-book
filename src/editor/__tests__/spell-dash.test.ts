// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { Editor } from "@tiptap/core";
import nspell from "nspell";
import aff from "../../../node_modules/dictionary-es-ar/index.aff?raw";
import dic from "../../../node_modules/dictionary-es-ar/index.dic?raw";
import { schemaExtensions } from "../extensions";
import { DialogueDash } from "../dialogueDash";
import { normalizeWord, parseDictionary, rankSuggestions, tokenize, wordsOfName } from "../spellWords";

let editor: Editor | undefined;
afterEach(() => { editor?.destroy(); editor = undefined; });

/** Types letter by letter, like a keyboard (so input rules run) */
function typeInto(e: Editor, text: string) {
  for (const ch of text) {
    const { from, to } = e.state.selection;
    const handled = e.view.someProp("handleTextInput", (f) => f(e.view, from, to, ch, () => e.state.tr.insertText(ch, from, to)));
    if (!handled) e.view.dispatch(e.state.tr.insertText(ch, from, to));
  }
}

describe("dialogue dash", () => {
  const make = () => {
    editor = new Editor({ extensions: [...schemaExtensions, DialogueDash], content: "<p></p>" });
    editor.commands.focus("end");
    return editor;
  };

  it("two hyphens become a dash, also mid-paragraph", () => {
    const e = make();
    typeInto(e, "--¿Qué mirás? --dijo.");
    expect(e.getText()).toBe("—¿Qué mirás? —dijo.");
  });

  it("a single hyphen doesn't change", () => {
    const e = make();
    typeInto(e, "medio-día");
    expect(e.getText()).toBe("medio-día");
  });

  it("three hyphens at the start are still a scene separator", () => {
    const e = make();
    typeInto(e, "---");
    expect(e.getJSON().content?.some((n) => n.type === "horizontalRule")).toBe(true);
  });
});

describe("spellchecker: words", () => {
  it("splits words and skips acronyms and numbers", () => {
    expect(tokenize("La ONU llegó el 3er día, ¿vió?").map((t) => t.word)).toEqual(["La", "llegó", "el", "día", "vió"]);
    const [t] = tokenize("  hola");
    expect([t.start, t.end]).toEqual([2, 6]);
  });

  it("entity names are split into words", () => {
    expect(wordsOfName("Valle de Ámbar-Gris")).toEqual(["valle", "de", "ámbar", "gris"]);
    expect(normalizeWord("Ñandú")).toBe("ñandú");
  });

  it("accent-only suggestions come first, keeping the word's capitalization", () => {
    expect(rankSuggestions("algun", ["alguna", "alguno", "algún"])[0]).toBe("algún");
    expect(rankSuggestions("Dificil", ["difícil", "dócil"])).toEqual(["Difícil", "Dócil"]);
  });

  it("the stored dictionary tolerates garbage", () => {
    expect(parseDictionary(null)).toEqual([]);
    expect(parseDictionary("{roto")).toEqual([]);
    expect(parseDictionary(JSON.stringify(["Zorvan", 3, ""]))).toEqual(["zorvan"]);
  });
});

describe("spellchecker: Spanish (Argentina) dictionary", () => {
  const sp = nspell(aff, dic);

  it("recognizes voseo and accents", () => {
    for (const w of ["querés", "tenés", "andá", "vení", "Ejército", "sobresaltó", "cosechado"]) expect(sp.correct(w), w).toBe(true);
    for (const w of ["algun", "dificil", "nesecito"]) expect(sp.correct(w), w).toBe(false);
  });
});
