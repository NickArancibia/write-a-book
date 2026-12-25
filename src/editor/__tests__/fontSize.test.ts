import { describe, expect, it } from "vitest";
import { FONT_SIZES, listedSizes, parseFontSize } from "../fontSize";

describe("font size typed by hand", () => {
  it("takes whole and decimal numbers, with a comma or a point", () => {
    expect(parseFontSize("19")).toBe(19);
    expect(parseFontSize(" 10,5 ")).toBe(10.5);
    expect(parseFontSize("10.5")).toBe(10.5);
    expect(parseFontSize("64")).toBe(64);
  });

  it("rejects what isn't a usable size", () => {
    for (const typed of ["", "2", "500", "abc", "12px", "-14", "1,2,3"]) expect(parseFontSize(typed)).toBeNull();
  });

  it("lists the current size in its place", () => {
    expect(listedSizes(null)).toBe(FONT_SIZES);
    expect(listedSizes(20)).toBe(FONT_SIZES);
    expect(listedSizes(19).slice(3, 6)).toEqual([18, 19, 20]);
  });
});
