import { describe, expect, it } from "vitest";
import { planEntityMove, withDescendants } from "../ordering";
import type { Entity } from "../../model/types";

const e = (id: string, sort = 0, parentId: string | null = null, type: EntityType = EntityType.Place): Entity => ({
  id, type, name: id, parentId, sort, fields: {}, notes: "", notesFormat: TextFormat.Rich, createdAt: "", updatedAt: "",
});
const apply = (all: Entity[], changed: Entity[] | null) => {
  const m = new Map((changed ?? []).map((c) => [c.id, c]));
  return all.map((x) => m.get(x.id) ?? x);
};
const order = (all: Entity[], parent: string | null) =>
  all.filter((x) => x.parentId === parent).sort((a, b) => a.sort - b.sort).map((x) => x.id);

describe("planEntityMove", () => {
  const base = [e("A", 1), e("B", 2), e("C", 3), e("A1", 1, "A"), e("A2", 2, "A")];

  it("reorders among siblings", () => {
    const out = apply(base, planEntityMove(base, "C", "A", "before"));
    expect(order(out, null)).toEqual(["C", "A", "B"]);
    const out2 = apply(base, planEntityMove(base, "A", "C", "after"));
    expect(order(out2, null)).toEqual(["B", "C", "A"]);
  });

  it("nests inside (at the end) and moves out to the top level", () => {
    const inside = apply(base, planEntityMove(base, "B", "A", "inside"));
    expect(order(inside, "A")).toEqual(["A1", "A2", "B"]);
    expect(order(inside, null)).toEqual(["A", "C"]);
    const root = apply(inside, planEntityMove(inside, "A1", null, "root"));
    expect(order(root, null)).toEqual(["A", "C", "A1"]);
  });

  it("dropping next to a child takes its parent", () => {
    const out = apply(base, planEntityMove(base, "C", "A1", "after"));
    expect(order(out, "A")).toEqual(["A1", "C", "A2"]);
  });

  it("rejects cycles, itself and another type", () => {
    expect(planEntityMove(base, "A", "A1", "inside")).toBeNull();
    expect(planEntityMove(base, "A", "A2", "before")).toBeNull();
    expect(planEntityMove(base, "A", "A", "after")).toBeNull();
    expect(planEntityMove([...base, e("P", 1, null, EntityType.Character)], "P", "A", "before")).toBeNull();
  });

  it("sorts entities without manual order by name before renumbering", () => {
    const legacy = [e("Zeta"), e("Alfa"), e("Medio")];
    const out = apply(legacy, planEntityMove(legacy, "Zeta", "Alfa", "after"));
    expect(order(out, null)).toEqual(["Alfa", "Zeta", "Medio"]);
  });
});

import { EntityType } from "../entities";
import { TextFormat } from "../documents";

describe("withDescendants", () => {
  it("includes children and grandchildren without duplicates", () => {
    const all = [e("N", 1), e("P1", 1, "N"), e("P2", 2, "N"), e("C", 1, "P1"), e("X", 2)];
    expect(withDescendants(all, ["N"]).sort()).toEqual(["C", "N", "P1", "P2"]);
    expect(withDescendants(all, ["P1", "C", "X"]).sort()).toEqual(["C", "P1", "X"]);
  });
});
