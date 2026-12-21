import { describe, expect, it } from "vitest";
import { ChapterType, chapterNumbers, showsPageNumbers } from "../documents";

describe("chapterNumbers", () => {
  it("numbers only the chapters: free pages are skipped", () => {
    const items = [
      { id: "dedication", chapterType: ChapterType.FreePage },
      { id: "a", chapterType: ChapterType.Chapter },
      { id: "part", chapterType: ChapterType.FreePage },
      { id: "b", chapterType: ChapterType.Chapter },
    ];
    expect(chapterNumbers(items)).toEqual({ dedication: null, a: 1, part: null, b: 2 });
  });
});

describe("showsPageNumbers", () => {
  it("only a free page can hide its page numbers", () => {
    expect(showsPageNumbers({ chapterType: ChapterType.FreePage, pageNumbers: false })).toBe(false);
    expect(showsPageNumbers({ chapterType: ChapterType.FreePage, pageNumbers: true })).toBe(true);
    expect(showsPageNumbers({ chapterType: ChapterType.Chapter, pageNumbers: false })).toBe(true);
  });
});
