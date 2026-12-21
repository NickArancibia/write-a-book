import { describe, expect, it } from "vitest";
import { areasAlongLine, areasNear, suggestParent } from "../placement";
import { RegionShape, type Entity, type Region } from "../../model/types";
import { EntityType } from "../../model/entities";
import { TextFormat } from "../../model/documents";

const ent = (id: string, parentId: string | null = null): Entity => ({
  id, type: EntityType.Place, name: id, parentId, fields: {}, notes: "", notesFormat: TextFormat.Rich, sort: 0, createdAt: "", updatedAt: "",
});
const reg = (id: string, entityId: string, points: [number, number][]): Region => ({ id, mapId: "m", entityId, points, color: "", shape: RegionShape.Area });

// Kingdom (0..200) with two provinces; another separate kingdom (300..400)
const entities = [ent("reino"), ent("norte", "reino"), ent("sur", "reino"), ent("otro")];
const areas = [
  reg("R", "reino", [[0, 0], [200, 0], [200, 200], [0, 200]]),
  reg("N", "norte", [[0, 0], [200, 0], [200, 100], [0, 100]]),
  reg("S", "sur", [[0, 100], [200, 100], [200, 200], [0, 200]]),
  reg("O", "otro", [[300, 0], [400, 0], [400, 200], [300, 200]]),
];

describe("suggestParent", () => {
  it("a point goes in the province that contains it", () => {
    expect(suggestParent([[50, 50]], "point", [50, 50], areas, entities)).toBe("norte");
  });

  it("a river crossing two provinces of the same kingdom goes in the kingdom", () => {
    expect(suggestParent([[100, 20], [100, 180]], "line", [100, 100], areas, entities)).toBe("reino");
  });

  it("a river inside a single province goes in that province", () => {
    expect(suggestParent([[20, 20], [180, 60]], "line", [100, 40], areas, entities)).toBe("norte");
  });

  it("a river that goes from one kingdom to another (or out to sea) is inside neither", () => {
    expect(suggestParent([[100, 50], [350, 50]], "line", [225, 50], areas, entities)).toBeNull();
  });
});

describe("areasAlongLine", () => {
  it("lists the provinces it crosses, in order", () => {
    const along = areasAlongLine([[100, 20], [100, 180]], areas, new Set(["R"]));
    expect(along.map((r) => r.entityId)).toEqual(["norte", "sur"]);
  });
});

describe("areasNear", () => {
  it("a bridge on the border between two provinces belongs to both (the containing one first)", () => {
    expect(areasNear([50, 97], areas, entities, 6)).toEqual(["norte", "sur"]);
  });

  it("far from the borders, only the province that contains it", () => {
    expect(areasNear([50, 50], areas, entities, 6)).toEqual(["norte"]);
  });

  it("between two kingdoms with no provinces in common", () => {
    expect(areasNear([250, 50], areas, entities, 60)).toEqual(["norte", "otro"]);
  });
});
