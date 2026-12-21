import { describe, expect, it } from "vitest";
import { findGaps, recentItems, relativeTime } from "../home";
import { plainText } from "../../lib/richText";
import type { Entity, MapMeta } from "../../model/types";
import { EntityType } from "../entities";
import { RelationKind } from "../relations";
import { ChapterType, DocKind, TextFormat } from "../documents";
import { RegionShape } from "../types";

const e = (id: string, type: EntityType, name: string, fields: Record<string, string> = {}, updatedAt = "2026-01-01T00:00:00Z"): Entity => ({
  id, type, name, parentId: null, fields, notes: "", notesFormat: TextFormat.Rich, sort: 0, createdAt: updatedAt, updatedAt,
});
const rich = (text: string) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const map: MapMeta = { id: "m", name: "Mapa", placeId: null, background: "", width: 1, height: 1, sort: 1, createdAt: "", updatedAt: "2026-01-03T00:00:00Z" };

describe("plainText", () => {
  it("reads editor JSON and plain text", () => {
    expect(plainText(rich("hola"))).toBe("hola");
    expect(plainText(JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] }))).toBe("");
    expect(plainText("  texto ")).toBe("texto");
    expect(plainText(undefined)).toBe("");
  });
});

describe("findGaps", () => {
  const entities = [
    e("p1", EntityType.Character, "Ana", { motivation: rich("venganza") }),
    e("p2", EntityType.Character, "Beto"),
    e("p3", EntityType.Character, ""),
    e("l1", EntityType.Place, "Provincia 3", { kind: "Provincia" }),
    e("l2", EntityType.Place, "Valle Gris", { kind: "Provincia" }),
  ];
  const relations = [{ id: "r", fromId: "p1", toId: "l2", kind: RelationKind.LivesIn, note: "" }];
  const regions = [{ id: "g", mapId: "m", entityId: "l1", points: [], color: "", shape: RegionShape.Area }];

  it("detects each kind of gap", () => {
    const gaps = Object.fromEntries(findGaps(entities, relations, regions, [map]).map((g) => [g.kind, g.entities.map((x) => x.id)]));
    expect(gaps).toEqual({
      unnamed: ["p3"],
      placeholderName: ["l1"],
      noMotivation: ["p2"],
      personNoPlace: ["p2"],
      placeNotOnMap: ["l2"],
    });
  });

  it("doesn't suggest maps if there are none, nor places if there are no places", () => {
    const kinds = findGaps(entities.filter((x) => x.type === EntityType.Character), [], [], []).map((g) => g.kind);
    expect(kinds).not.toContain("placeNotOnMap");
    expect(kinds).not.toContain("personNoPlace");
  });
});

describe("recentItems", () => {
  it("sorts by last modification mixing entities, notes and maps", () => {
    const items = recentItems(
      [e("a", EntityType.Character, "A", {}, "2026-01-01T00:00:00Z"), e("b", EntityType.Place, "B", {}, "2026-01-05T00:00:00Z")],
      [{ id: "d", kind: DocKind.Note, parentId: null, title: "N", format: TextFormat.Rich, status: "", synopsis: "", chapterType: ChapterType.Chapter, pageNumbers: true, sort: 1, createdAt: "", updatedAt: "2026-01-04T00:00:00Z" }],
      [map],
    );
    expect(items.map((i) => i.id)).toEqual(["b", "d", "m", "a"]);
  });
});

describe("relativeTime", () => {
  it("formats in the requested language", () => {
    const now = Date.parse("2026-01-10T12:00:00Z");
    expect(relativeTime("2026-01-10T11:55:00Z", "es", now)).toBe("hace 5 minutos");
    expect(relativeTime("2026-01-09T12:00:00Z", "es", now)).toBe("ayer");
    expect(relativeTime("2026-01-10T11:59:50Z", "en", now)).toBe("now");
  });
});
