import { describe, expect, it } from "vitest";
import { Role, inferredSiblings, layoutFamily, layoutNetwork, relationFor, roleOf } from "../kinship";
import type { Relation } from "../types";
import { RelationKind } from "../relations";

const rel = (fromId: string, toId: string, kind: RelationKind, id = `${fromId}-${kind}-${toId}`): Relation => ({ id, fromId, toId, kind, note: "" });

describe("roles", () => {
  it("the same link reads differently from each entity", () => {
    const r = rel("father", "daughter", RelationKind.Parent);
    expect(roleOf(r, "daughter")).toBe(Role.Parent);
    expect(roleOf(r, "father")).toBe(Role.Child);
    const m = rel("teacher", "student", RelationKind.Mentor);
    expect(roleOf(m, "student")).toBe(Role.Mentor);
    expect(roleOf(m, "teacher")).toBe(Role.Apprentice);
    expect(roleOf(rel("a", "b", RelationKind.Friend), "b")).toBe(Role.Friend);
  });

  it("relationFor stores the correct direction", () => {
    expect(relationFor(Role.Parent, "me", "other")).toEqual({ kind: RelationKind.Parent, fromId: "other", toId: "me" });
    expect(relationFor(Role.Child, "me", "other")).toEqual({ kind: RelationKind.Parent, fromId: "me", toId: "other" });
    expect(relationFor(Role.Vassal, "me", "other")).toEqual({ kind: RelationKind.Liege, fromId: "me", toId: "other" });
    for (const role of [Role.Parent, Role.Child, Role.Partner, Role.Mentor, Role.Apprentice, Role.Liege, Role.Vassal, Role.Rival]) {
      const r = relationFor(role, "me", "other");
      expect(roleOf({ id: "x", note: "", ...r }, "me")).toBe(role);
    }
  });

  it("infers siblings from a shared father or mother", () => {
    const rels = [rel("p", "a", RelationKind.Parent), rel("p", "b", RelationKind.Parent), rel("m", "c", RelationKind.Parent), rel("m", "a", RelationKind.Parent), rel("a", "d", RelationKind.Sibling)];
    expect(inferredSiblings("a", rels).map((s) => s.id).sort()).toEqual(["b", "c"]);
    expect(inferredSiblings("d", rels)).toEqual([]);
  });
});

describe("layoutFamily", () => {
  const opts = { nodeW: 100, gapX: 20, rowH: 100, name: (id: string) => id };
  it("children below their parents, partners on the same row and no overlaps", () => {
    const rels = [
      rel("grandpa", "father", RelationKind.Parent), rel("father", "mother", RelationKind.Partner),
      rel("father", "k1", RelationKind.Parent), rel("mother", "k1", RelationKind.Parent), rel("mother", "k2", RelationKind.Parent),
    ];
    const ids = ["grandpa", "father", "mother", "k1", "k2"];
    const out = layoutFamily(ids, rels, opts);
    expect(out.get("grandpa")!.gen).toBe(0);
    expect(out.get("father")!.gen).toBe(1);
    expect(out.get("mother")!.gen).toBe(1); // moves up with their partner
    expect(out.get("k1")!.gen).toBe(2);
    for (const row of [["father", "mother"], ["k1", "k2"]]) {
      expect(Math.abs(out.get(row[0])!.x - out.get(row[1])!.x)).toBeGreaterThanOrEqual(120);
    }
    // children sit under the couple
    const mid = (out.get("father")!.x + out.get("mother")!.x) / 2;
    const kids = (out.get("k1")!.x + out.get("k2")!.x) / 2;
    expect(Math.abs(mid - kids)).toBeLessThan(121);
  });

  it("doesn't hang on cycles", () => {
    const out = layoutFamily(["a", "b"], [rel("a", "b", RelationKind.Parent), rel("b", "a", RelationKind.Parent)], opts);
    expect(out.size).toBe(2);
  });
});

describe("layoutNetwork", () => {
  it("is deterministic and keeps nodes apart", () => {
    const ids = ["a", "b", "c", "d"];
    const links = [{ a: "a", b: "b" }, { a: "b", b: "c" }];
    const p1 = layoutNetwork(ids, links, { linkLength: 150, name: (id) => id });
    const p2 = layoutNetwork(ids, links, { linkLength: 150, name: (id) => id });
    expect([...p1.values()]).toEqual([...p2.values()]);
    for (const a of ids) for (const b of ids) if (a < b) expect(Math.hypot(p1.get(a)!.x - p1.get(b)!.x, p1.get(a)!.y - p1.get(b)!.y)).toBeGreaterThan(60);
  });
});
