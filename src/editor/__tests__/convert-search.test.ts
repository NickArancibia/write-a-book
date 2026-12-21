// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { markdownToJSON, parseRich, isRich } from "../convert";
import { collectPending } from "../pending";
import { schemaExtensions } from "../extensions";
import { findTextMatches } from "../search";

describe("markdownToJSON", () => {
  it("converts lists and turns hand-written pending items into marks", () => {
    const json = markdownToJSON(
      "Un valle (*pensar nombre del valle*) que se inunda cada año.\n\n- Regente - Corvin\n- Le debe a *ver*",
    );
    expect(json.content?.[0].type).toBe("paragraph");
    expect(json.content?.[1].type).toBe("bulletList");
    const pending = collectPending(json);
    expect(pending.map((p) => p.text)).toEqual(["pensar nombre del valle", "ver"]);
    expect(pending[0].before).toBe("Un valle (");
    expect(pending[0].after).toBe(") que se inunda cada año.");
  });

  it("keeps emphasis that is not a pending item", () => {
    const json = markdownToJSON("conocidos como *marinos*.");
    const text = json.content?.[0].content?.find((n) => n.text === "marinos");
    expect(text?.marks).toEqual([{ type: "italic" }]);
  });

  it("parseRich tells editor JSON apart from old text", () => {
    expect(parseRich("")).toBeNull();
    const rich = JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] });
    expect(isRich(rich)).toBe(true);
    expect(parseRich(rich)).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
    expect(parseRich("hola")?.content?.[0].content?.[0].text).toBe("hola");
  });
});

describe("findTextMatches", () => {
  const schema = getSchema(schemaExtensions);
  const node = (json: object) => schema.nodeFromJSON(json);

  it("ignores case and accents and crosses formatting changes", () => {
    const d = node({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "La Nación de " }, { type: "text", text: "Valmora", marks: [{ type: "bold" }] }] },
        { type: "paragraph", content: [{ type: "text", text: "otra nacion más" }] },
      ],
    });
    const m = findTextMatches(d, "nacion");
    expect(m.length).toBe(2);
    expect(d.textBetween(m[0].from, m[0].to)).toBe("Nación");
    expect(d.textBetween(m[1].from, m[1].to)).toBe("nacion");
    const cross = findTextMatches(d, "de valm");
    expect(d.textBetween(cross[0].from, cross[0].to)).toBe("de Valm");
    expect(findTextMatches(d, "")).toEqual([]);
  });
});
