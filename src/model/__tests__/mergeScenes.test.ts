import { describe, expect, it } from "vitest";
import { mergeScenes } from "../mergeScenes";
import type { DocMeta } from "../../model/types";
import { ChapterType, DocKind, TextFormat } from "../documents";

const d = (id: string, kind: DocMeta["kind"], parentId: string | null, title: string, sort: number): DocMeta => ({
  id, kind, parentId, title, format: TextFormat.Rich, status: "", synopsis: "", chapterType: ChapterType.Chapter, pageNumbers: true, sort, createdAt: "", updatedAt: "",
});
const rich = (...paras: string[]) => JSON.stringify({ type: "doc", content: paras.map((p) => ({ type: "paragraph", content: [{ type: "text", text: p }] })) });

describe("mergeScenes", () => {
  it("moves scene text to the end of the chapter, with separator and title", () => {
    const docs = [d("c", DocKind.Chapter, "b", "Capítulo", 1), d("s2", DocKind.Scene, "c", "", 3), d("s1", DocKind.Scene, "c", "En el puerto", 2)];
    const out = mergeScenes(docs, { c: rich("Inicio."), s1: rich("Escena uno."), s2: rich("Escena dos.") });
    const content = JSON.parse(out.chapters.get("c")!).content;
    expect(content.map((b: { type: string; content?: { text: string }[] }) => b.type === "horizontalRule" ? "***" : b.content?.[0].text)).toEqual([
      "Inicio.", "***", "En el puerto", "Escena uno.", "***", "Escena dos.",
    ]);
    expect(content[2].content[0].marks).toEqual([{ type: "italic" }]);
    expect(out.removed.sort()).toEqual(["s1", "s2"]);
  });

  it("an empty chapter doesn't start with a separator; scenes without a chapter are kept separately", () => {
    const docs = [d("c", DocKind.Chapter, "b", "C", 1), d("s", DocKind.Scene, "c", "", 2), d("x", DocKind.Scene, "nadie", "Suelta", 3)];
    const out = mergeScenes(docs, { c: "", s: rich("Solo esto.") });
    expect(JSON.parse(out.chapters.get("c")!).content.map((b: { type: string }) => b.type)).toEqual(["paragraph"]);
    expect(out.orphans).toEqual(["x"]);
  });

  it("without scenes nothing changes", () => {
    expect(mergeScenes([d("c", DocKind.Chapter, "b", "C", 1)], {}).chapters.size).toBe(0);
  });
});
