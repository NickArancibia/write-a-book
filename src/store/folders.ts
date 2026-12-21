/* Folders slice: sidebar folders (single level, per group) and `relocate`, which moves top-level
   entries, notes and maps between folders and renumbers each folder in display order. */

import * as repo from "../data/repo";
import { FolderScope, type DocMeta, type Entity, type Folder, type MapMeta } from "../model/types";
import { bySortThenName, insertNear, nextSort, planRelocate, type RootItem } from "../model/ordering";
import { DocKind } from "../model/documents";
import { entityTypeOfScope, folderScopeOf, parseRowKey, rowKey } from "../model/rowKeys";
import type { FoldersSlice, SliceCreator } from "./types";

export const createFoldersSlice: SliceCreator<FoldersSlice> = (set, get, { schedule, fail, pending }) => ({
  folders: [],

  createFolder(scope, name, keys) {
    const folder: Folder = { id: repo.newId(), scope, name, sort: nextSort(get().folders.filter((f) => f.scope === scope)) };
    set({ folders: [...get().folders, folder] });
    schedule(`folder:${folder.id}`, () => repo.saveFolder(folder));
    if (keys.length) get().relocate(keys, folder.id);
    return folder.id;
  },

  renameFolder(id, name) {
    let updated: Folder | undefined;
    set({ folders: get().folders.map((f) => (f.id === id ? (updated = { ...f, name }) : f)) });
    if (updated) { const snap = updated; schedule(`folder:${id}`, () => repo.saveFolder(snap)); }
  },

  async deleteFolder(id, withContents) {
    const inside = [
      ...get().entities.filter((e) => e.folderId === id && !e.parentId).map((e) => rowKey("entity", e.id)),
      ...get().docs.filter((d) => d.folderId === id).map((d) => rowKey("doc", d.id)),
      ...get().maps.filter((m) => m.folderId === id).map((m) => rowKey("map", m.id)),
    ];
    if (withContents) {
      const rows = inside.map(parseRowKey);
      await get().deleteEntities(rows.filter((r) => r.kind === "entity").map((r) => r.id));
      for (const r of rows) {
        if (r.kind === "doc") await get().deleteDoc(r.id);
        if (r.kind === "map") await get().deleteMap(r.id);
      }
    } else {
      get().relocate(inside, null);
    }
    pending.delete(`folder:${id}`);
    try { await get().flush(); await repo.removeFolder(id); } catch (err) { fail(err); }
    set({
      folders: get().folders.filter((f) => f.id !== id),
      entities: get().entities.map((e) => (e.folderId === id ? { ...e, folderId: null } : e)),
    });
  },

  moveFolder(id, refId, position) {
    const moving = get().folders.find((f) => f.id === id);
    if (!moving || id === refId) return;
    const same = insertNear(
      get().folders.filter((f) => f.scope === moving.scope && f.id !== id).sort((a, b) => a.sort - b.sort),
      refId, moving, position,
    );
    const next = new Map(same.map((f, i) => [f.id, i + 1]));
    const changed: Folder[] = [];
    set({
      folders: get().folders.map((f) => {
        const sort = next.get(f.id);
        if (sort === undefined || sort === f.sort) return f;
        const n = { ...f, sort };
        changed.push(n);
        return n;
      }),
    });
    for (const f of changed) schedule(`folder:${f.id}`, () => repo.saveFolder(f));
  },

  relocate(keys, folderId, refKey, position) {
    if (!keys.length) return;
    const { entities, docs, maps } = get();
    const scopeOf = (key: string) => folderScopeOf(key, { entities, docs, maps });
    const scope = scopeOf(keys[0]);
    if (!scope) return;
    const moving = keys.filter((k) => scopeOf(k) === scope);
    // Top-level items of the group, in display order (entries inside another aren't in folders)
    let roots: { key: string; sort: number; folderId: string | null }[];
    const type = entityTypeOfScope(scope);
    if (type) {
      const same = entities.filter((e) => e.type === type);
      const ids = new Set(same.map((e) => e.id));
      roots = same.filter((e) => !e.parentId || !ids.has(e.parentId)).sort(bySortThenName)
        .map((e) => ({ key: rowKey("entity", e.id), sort: e.sort, folderId: e.folderId ?? null }));
    } else if (scope === FolderScope.Note) {
      roots = docs.filter((d) => d.kind === DocKind.Note).sort((a, b) => a.sort - b.sort).map((d) => ({ key: rowKey("doc", d.id), sort: d.sort, folderId: d.folderId ?? null }));
    } else {
      roots = [...maps].sort((a, b) => a.sort - b.sort).map((m) => ({ key: rowKey("map", m.id), sort: m.sort, folderId: m.folderId ?? null }));
    }
    const visible: RootItem[] = roots.map((r, i) => ({ ...r, sort: i + 1 }));
    const plan = planRelocate(visible, moving, folderId, refKey, position);
    // Full result: each folder (and the loose items) numbered 1, 2, 3… according to how it ends up on screen
    const final = [...visible.map((v) => ({ key: v.key, rank: v.sort, folderId: v.folderId })),
      ...moving.filter((k) => !visible.some((v) => v.key === k)).map((k) => ({ key: k, rank: 0, folderId }))]
      .map((it) => { const p = plan.get(it.key); return p ? { key: it.key, rank: p.sort, folderId: p.folderId } : it; });
    const next = new Map<string, { sort: number; folderId: string | null }>();
    for (const f of new Set(final.map((x) => x.folderId))) {
      final.filter((x) => x.folderId === f).sort((a, b) => a.rank - b.rank).forEach((x, i) => next.set(x.key, { sort: i + 1, folderId: f }));
    }
    const real = new Map(roots.map((r) => [r.key, r]));
    for (const [k, v] of [...next]) {
      const r = real.get(k);
      if (r && r.sort === v.sort && r.folderId === v.folderId) next.delete(k);
    }
    if (!next.size) return;
    const changedE: Entity[] = [], changedD: DocMeta[] = [], changedM: MapMeta[] = [];
    set({
      entities: entities.map((e) => { const p = next.get(rowKey("entity", e.id)); if (!p) return e; const n = { ...e, ...p, parentId: real.has(rowKey("entity", e.id)) ? e.parentId : null }; changedE.push(n); return n; }),
      docs: docs.map((d) => { const p = next.get(rowKey("doc", d.id)); if (!p) return d; const n = { ...d, ...p }; changedD.push(n); return n; }),
      maps: maps.map((m) => { const p = next.get(rowKey("map", m.id)); if (!p) return m; const n = { ...m, ...p }; changedM.push(n); return n; }),
    });
    for (const e of changedE) schedule(`entity:${e.id}`, () => repo.saveEntity(e));
    for (const d of changedD) schedule(`docmeta:${d.id}`, () => repo.saveDocMeta(d));
    for (const m of changedM) schedule(`map:${m.id}`, () => repo.saveMap(m));
  },
});
