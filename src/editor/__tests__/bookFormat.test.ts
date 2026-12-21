import { describe, expect, it } from "vitest";
import { DEFAULT_BOOK_FORMAT, PAGE_SIZE_ORDER, PageSize, pageGeometry, parseBookFormat } from "../bookFormat";

describe("book format: page size", () => {
  it("old projects (no saved size) use the novel page", () => {
    expect(parseBookFormat(JSON.stringify({ font: "lora", size: 20 })).page).toBe(PageSize.Novel);
    expect(parseBookFormat(null).page).toBe(DEFAULT_BOOK_FORMAT.page);
  });

  it("an unknown size falls back to the novel size", () => {
    expect(parseBookFormat(JSON.stringify({ page: "carta" })).page).toBe(PageSize.Novel);
  });

  it("the language: what was saved, if it's known", () => {
    expect(parseBookFormat(JSON.stringify({ language: "en-GB" })).language).toBe("en-GB");
    expect(parseBookFormat(JSON.stringify({ language: "xx" })).language).toBe(DEFAULT_BOOK_FORMAT.language);
    expect(parseBookFormat(null).language).toBe(DEFAULT_BOOK_FORMAT.language);
  });

  it("the page keeps the paper proportions and leaves room for the text", () => {
    for (const id of PAGE_SIZE_ORDER) {
      const g = pageGeometry(id);
      expect(g.height / g.width).toBeGreaterThan(1.3);
      expect(g.width - g.left - g.right).toBeGreaterThan(g.width * 0.6);
      expect(g.height - g.top - g.bottom).toBeGreaterThan(g.height * 0.7);
    }
    // 15 × 23 cm at 18 px = 11 pt: about 696 px wide
    expect(pageGeometry(PageSize.Novel).width).toBe(696);
  });
});
