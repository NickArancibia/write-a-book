import { describe, expect, it } from "vitest";
import { numberPages } from "../pageNumbers";

describe("numberPages", () => {
  it("continues the numbering from one chapter to the next", () => {
    expect(numberPages(["a", "b", "c"], { a: 2, b: 5, c: 1 })).toEqual({ first: { a: 1, b: 3, c: 8 }, total: 8 });
  });

  it("counts an empty chapter as one page", () => {
    expect(numberPages(["a", "b"], { a: 0, b: 3 })).toEqual({ first: { a: 1, b: 2 }, total: 4 });
  });

  it("doesn't number what comes after a chapter that hasn't been counted yet", () => {
    expect(numberPages(["a", "b", "c"], { a: 2, c: 4 })).toEqual({ first: { a: 1, b: 3, c: null }, total: null });
  });

  it("has no pages without chapters", () => {
    expect(numberPages([], {})).toEqual({ first: {}, total: 0 });
  });
});
