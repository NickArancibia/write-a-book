// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/core";
import { jsonToMarkdown } from "../markdown";
import { markdownToJSON } from "../convert";
import { collectPending } from "../pending";
import { countWords, wordsOf } from "../words";

const t = (text: string, marks: JSONContent["marks"] = []): JSONContent => ({ type: "text", text, ...(marks?.length ? { marks } : {}) });
const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });

describe("countWords", () => {
  it("counts Spanish words, with hyphens and apostrophes", () => {
    expect(countWords("La niña —dijo— vio el año-luz.")).toBe(6);
    expect(countWords("")).toBe(0);
    expect(countWords("  ¿Quién?  ¡Yo! ")).toBe(2);
  });
  it("counts the text of an editor document", () => {
    expect(wordsOf(JSON.stringify(doc(p(t("Uno dos")), p(t("tres")))))).toBe(3);
    expect(wordsOf("")).toBe(0);
  });
});

describe("Markdown round trip", () => {
  const original = doc(
    { type: "heading", attrs: { level: 2 }, content: [t("Capítulo uno")] },
    p(t("Texto "), t("fuerte", [{ type: "bold" }]), t(" y "), t("suave", [{ type: "italic" }]), t(".")),
    p(t("Algo por "), t("pensar", [{ type: "pending", attrs: { id: "abc" } }])),
    { type: "bulletList", content: [{ type: "listItem", content: [p(t("uno"))] }, { type: "listItem", content: [p(t("dos"))] }] },
  );

  it("converts to readable Markdown", () => {
    const md = jsonToMarkdown(original);
    expect(md).toContain("## Capítulo uno");
    expect(md).toContain("**fuerte**");
    expect(md).toContain("*suave*");
    expect(md).toContain("- uno\n- dos");
  });

  it("pending items are written as ==text==", () => {
    expect(jsonToMarkdown(original)).toContain("Algo por ==pensar==");
    expect(collectPending(markdownToJSON("Falta ==elegir nombre== acá", { detectPending: false })).map((p) => p.text)).toEqual(["elegir nombre"]);
    expect(collectPending(markdownToJSON("1 + 1 \\== 2", { detectPending: false }))).toEqual([]);
  });

  it("converting back keeps text, headings, marks and pending items", () => {
    const back = markdownToJSON(jsonToMarkdown(original), { detectPending: false });
    expect(back.content?.[0]).toMatchObject({ type: "heading", attrs: { level: 2 } });
    expect(collectPending(back).map((p) => [p.text, p.before])).toEqual([["pensar", "Algo por "]]);
    expect(wordsOf(JSON.stringify(back))).toBe(wordsOf(JSON.stringify(original)));
  });

  it("without detecting them, an italic 'ver' does NOT become pending", () => {
    expect(collectPending(markdownToJSON("Hay que *ver* esto", { detectPending: false }))).toEqual([]);
    expect(collectPending(markdownToJSON("Hay que *ver* esto"))).toHaveLength(1);
  });
});
