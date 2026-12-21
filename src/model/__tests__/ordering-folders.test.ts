import { describe, expect, it } from "vitest";
import { planRelocate, type RootItem } from "../ordering";

const items: RootItem[] = [
  { key: "a", sort: 1, folderId: null },
  { key: "b", sort: 2, folderId: null },
  { key: "c", sort: 3, folderId: null },
  { key: "x", sort: 1, folderId: "f" },
  { key: "y", sort: 2, folderId: "f" },
];

describe("planRelocate", () => {
  it("puts several items at the end of a folder, in the given order", () => {
    const out = planRelocate(items, ["c", "a"], "f");
    expect(out.get("c")).toEqual({ sort: 3, folderId: "f" });
    expect(out.get("a")).toEqual({ sort: 4, folderId: "f" });
    expect(out.has("x")).toBe(false); // items already in the right place don't change
  });

  it("takes out of the folder and places before a loose item", () => {
    const out = planRelocate(items, ["y"], null, "b", "before");
    expect(out.get("y")).toEqual({ sort: 2, folderId: null });
    expect(out.get("b")).toEqual({ sort: 3, folderId: null });
    expect(out.get("c")).toEqual({ sort: 4, folderId: null });
  });

  it("reorders within the same folder", () => {
    const out = planRelocate(items, ["y"], "f", "x", "before");
    expect(out.get("y")).toEqual({ sort: 1, folderId: "f" });
    expect(out.get("x")).toEqual({ sort: 2, folderId: "f" });
  });
});
