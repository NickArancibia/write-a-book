import { describe, expect, it } from "vitest";
import { ChapterType, DocKind, DocStatus, TextFormat } from "../../model/documents";
import type { DocMeta } from "../../model/types";
import { screenFor } from "../screen";

const doc = (id: string, kind: DocMeta["kind"], parentId: string | null = null): DocMeta => ({
  id, kind, title: "", parentId, sort: 1, format: TextFormat.Rich, status: DocStatus.None, synopsis: "", chapterType: ChapterType.Chapter, pageNumbers: true, createdAt: "", updatedAt: "",
});
const docs = [doc("b", DocKind.Book), doc("c", DocKind.Chapter, "b"), doc("n", DocKind.Note), doc("lost", DocKind.Chapter, "gone")];

describe("screenFor", () => {
  it("opens a chapter within its book", () => {
    expect(screenFor({ kind: "doc", id: "c" }, docs)).toEqual({ kind: "manuscript", book: "b", mode: "write", chapter: "c" });
  });

  it("keeps reading if that book was being read", () => {
    const reading = (book: string) => ({ kind: "manuscript", book, mode: "read" }) as const;
    expect(screenFor({ kind: "doc", id: "c" }, docs, reading("b"))).toMatchObject({ mode: "read" });
    expect(screenFor({ kind: "doc", id: "c" }, docs, reading("other"))).toMatchObject({ mode: "write" });
  });

  it("leaves everything else as it is", () => {
    for (const sel of [null, { kind: "doc", id: "b" }, { kind: "doc", id: "n" }, { kind: "doc", id: "lost" }, { kind: "entity", id: "c" }] as const) {
      expect(screenFor(sel, docs)).toEqual(sel);
    }
  });
});
