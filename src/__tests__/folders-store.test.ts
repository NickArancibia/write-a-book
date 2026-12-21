import { describe, expect, it, vi } from "vitest";

vi.mock("../data/repo", () => ({
  newId: (() => { let n = 0; return () => `id${++n}`; })(),
  saveEntity: vi.fn(), saveDocMeta: vi.fn(), saveMap: vi.fn(), saveFolder: vi.fn(), removeFolder: vi.fn(),
}));

import { useApp } from "../store";
import { FolderScope, type Entity } from "../model/types";
import { EntityType } from "../model/entities";
import { TextFormat } from "../model/documents";

const person = (id: string, name: string, sort = 0, folderId: string | null = null): Entity => ({
  id, type: EntityType.Character, name, parentId: null, fields: {}, notes: "", notesFormat: TextFormat.Rich, sort, folderId, createdAt: "", updatedAt: "",
});
const view = () => {
  const es = useApp.getState().entities;
  const by = (f: string | null) => es.filter((e) => (e.folderId ?? null) === f).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)).map((e) => e.name);
  return { loose: by(null), folders: Object.fromEntries(useApp.getState().folders.map((f) => [f.name, by(f.id)])) };
};

describe("folders in the store", () => {
  it("grouping, ungrouping and moving keeps the order of untouched items", () => {
    useApp.setState({ entities: ["Dario", "Lara", "Mara", "Nima", "Oren", "Sela", "Teo"].map((n, i) => person(`p${i}`, n)), folders: [], docs: [], maps: [] });
    const k = (n: string) => `entity:${useApp.getState().entities.find((e) => e.name === n)!.id}`;
    const f = useApp.getState().createFolder(FolderScope.entity(EntityType.Character), "Familia", [k("Mara"), k("Teo")]);
    expect(view()).toEqual({ loose: ["Dario", "Lara", "Nima", "Oren", "Sela"], folders: { Familia: ["Mara", "Teo"] } });
    useApp.getState().relocate([k("Lara")], f);
    expect(view()).toEqual({ loose: ["Dario", "Nima", "Oren", "Sela"], folders: { Familia: ["Mara", "Teo", "Lara"] } });
    useApp.getState().relocate([k("Teo")], null);
    expect(view()).toEqual({ loose: ["Dario", "Nima", "Oren", "Sela", "Teo"], folders: { Familia: ["Mara", "Lara"] } });
    useApp.getState().relocate([k("Mara"), k("Lara")], null, k("Nima"), "before");
    expect(view()).toEqual({ loose: ["Dario", "Mara", "Lara", "Nima", "Oren", "Sela", "Teo"], folders: { Familia: [] } });
  });
});
