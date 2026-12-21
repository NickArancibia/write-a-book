import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/core";
import { collectPending, removePendingFromJSON } from "../pending";

const t = (text: string, pending?: string, extra: JSONContent["marks"] = []): JSONContent => ({
  type: "text",
  text,
  ...(pending || extra?.length ? { marks: [...(extra ?? []), ...(pending ? [{ type: "pending", attrs: { id: pending } }] : [])] } : {}),
});
const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });

describe("collectPending", () => {
  it("returns marked text and paragraph context", () => {
    const d = doc(
      p(t("Una cabaña en el monte "), t("ver cuál", "a1"), t(" y piden leña.")),
      { type: "bulletList", content: [{ type: "listItem", content: [p(t("Le debe a "), t("pensar", "b2"))] }] },
    );
    expect(collectPending(d)).toEqual([
      { id: "a1", text: "ver cuál", before: "Una cabaña en el monte ", after: " y piden leña." },
      { id: "b2", text: "pensar", before: "Le debe a ", after: "" },
    ]);
  });

  it("joins parts of the same pending item even with different formatting or across paragraphs", () => {
    const d = doc(
      p(t("uno ", "x"), t("dos", "x", [{ type: "bold" }])),
      p(t("tres", "x"), t(" fin")),
    );
    expect(collectPending(d)).toEqual([{ id: "x", text: "uno dos tres", before: "", after: " fin" }]);
  });

  it("accepts empty documents", () => {
    expect(collectPending(null)).toEqual([]);
    expect(collectPending(doc(p()))).toEqual([]);
  });
});

describe("removePendingFromJSON", () => {
  it("removes only that mark and keeps the text and other formatting", () => {
    const d = doc(p(t("a", "x", [{ type: "bold" }]), t("b", "y"), t("c", "x")));
    const out = removePendingFromJSON(d, "x");
    expect(out).toEqual(doc(p(t("a", undefined, [{ type: "bold" }]), t("b", "y"), t("c"))));
    expect(collectPending(out).map((i) => i.id)).toEqual(["y"]);
    // does not mutate the original
    expect(collectPending(d).map((i) => i.id)).toEqual(["x", "y"]);
  });
});
