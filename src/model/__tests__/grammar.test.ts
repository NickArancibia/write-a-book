import { describe, expect, it } from "vitest";
import { matchesByParagraph, parseIgnored, takeBatch, unfinishedFrom, withIgnored, type RawMatch } from "../grammar";

const raw = (offset: number, length: number, category = "DIACRITICS", id = "TU_TILDE", issueType = "misspelling"): RawMatch => ({
  offset, length, sentence: " Una frase. ", replacements: ["a", "b", "c", "d", "e"].map((value) => ({ value })),
  rule: { id, issueType, category: { id: category } },
});

describe("matchesByParagraph", () => {
  it("places each suggestion in its paragraph", () => {
    const [first, second] = matchesByParagraph(["0123456789", "0123456789"], [raw(2, 3), raw(12, 4)]);
    expect(first).toEqual([{ from: 2, to: 5, replacements: ["a", "b", "c", "d"], key: "TU_TILDE:Una frase." }]);
    expect(second).toMatchObject([{ from: 0, to: 4 }]);
  });

  it("drops the ones that go across paragraphs", () => {
    expect(matchesByParagraph(["0123456789", "0123456789"], [raw(8, 6)])).toEqual([[], []]);
  });

  it("keeps grammar and accents, and drops spelling, voseo, punctuation and style", () => {
    const kept = (m: RawMatch) => matchesByParagraph(["0123456789"], [m])[0].length === 1;
    expect(kept(raw(0, 2, "AGREEMENT_NOUNS"))).toBe(true);
    expect(kept(raw(0, 2, "TYPOGRAPHY", "ES_QUESTION_MARK"))).toBe(true);
    for (const category of ["TYPOS", "LANGUAGE_VARIANTS", "TYPOGRAPHY", "CASING", "STYLE"]) expect(kept(raw(0, 2, category))).toBe(false);
    expect(kept(raw(0, 2, "MISC", "X", "style"))).toBe(false);
  });
});

describe("takeBatch", () => {
  it("takes as many paragraphs as fit, and at least one", () => {
    expect(takeBatch(["aaaa", "bbbb", "cccc"], 13)).toEqual(["aaaa", "bbbb"]);
    expect(takeBatch(["a".repeat(50), "b"], 10)).toEqual(["a".repeat(50)]);
    expect(takeBatch([], 10)).toEqual([]);
  });

  it("counts bytes: accented letters take two", () => {
    expect(takeBatch(["ññññ", "bb"], 12)).toEqual(["ññññ"]);
  });
});

describe("unfinishedFrom", () => {
  it("finds the sentence being written", () => {
    const text = "Llovía. Nadie vino. El no";
    expect(unfinishedFrom(text, text.length)).toBe(text.indexOf("El no"));
    expect(unfinishedFrom("El no", 5)).toBe(0);
  });

  it("there isn't one when it's finished or the cursor is elsewhere", () => {
    for (const text of ["El no vino.", "—¿Quién? ", "«Nadie vino.»", "Nadie…"]) expect(unfinishedFrom(text, text.length)).toBeNull();
    expect(unfinishedFrom("Nadie vino hoy", 5)).toBeNull();
  });
});

describe("ignored suggestions", () => {
  it("reads what's stored, whatever it is", () => {
    expect(parseIgnored('["a","b",3]')).toEqual(["a", "b"]);
    for (const bad of [null, "", "{", "{}"]) expect(parseIgnored(bad)).toEqual([]);
  });

  it("adds without repeating and keeps the latest", () => {
    expect(withIgnored(["a"], "a")).toEqual(["a"]);
    const many = Array.from({ length: 500 }, (_, i) => `k${i}`);
    expect(withIgnored(many, "new")).toHaveLength(500);
    expect(withIgnored(many, "new")[499]).toBe("new");
  });
});
