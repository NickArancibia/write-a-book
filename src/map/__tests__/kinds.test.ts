import { describe, expect, it } from "vitest";
import { kindFromLabel, placeIconKey, textureOf } from "../kinds";

describe("place kinds", () => {
  it("recognizes the kind in any language and without accents", () => {
    expect(kindFromLabel("Bosque")?.texture).toBe("forest");
    expect(kindFromLabel("lake")?.texture).toBe("water");
    expect(kindFromLabel("Montana")?.id).toBe("mountain");
    expect(kindFromLabel("Rosedal")).toBeUndefined();
  });

  it("texture and icon come from the kind; the chosen icon wins", () => {
    expect(textureOf({ fields: { kind: "Lago" } })).toBe("water");
    expect(textureOf({ fields: { kind: "Provincia" } })).toBeUndefined();
    expect(placeIconKey({ fields: { kind: "Bosque" } })).toBe("trees");
    expect(placeIconKey({ fields: { kind: "Bosque", icon: "pine" } })).toBe("pine");
    expect(placeIconKey({ fields: {} })).toBe("pin");
  });
});
