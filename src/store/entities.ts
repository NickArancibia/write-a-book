/* Entities slice: the entries (characters, places, events…): create, edit, move, duplicate and delete
   (deleting takes their descendants, regions and relations with them). */

import { currentDict } from "../i18n";
import * as repo from "../data/repo";
import { nextSort, planEntityMove, withDescendants } from "../model/ordering";
import { patchById } from "./saveQueue";
import type { EntitiesSlice, SliceCreator } from "./types";

export const createEntitiesSlice: SliceCreator<EntitiesSlice> = (set, get, { schedule, fail, pending }) => ({
  entities: [],

  async createEntity(type, parentId = null, opts = {}) {
    try {
      const siblings = get().entities.filter((x) => x.type === type && x.parentId === parentId);
      const sort = nextSort(siblings);
      const e = await repo.insertEntity(type, "", parentId, { sort });
      set(opts.open === false ? { entities: [...get().entities, e] } : { entities: [...get().entities, e], selection: { kind: "entity", id: e.id } });
      return e.id;
    } catch (err) { fail(err); return null; }
  },

  setEntityField(id, key, value) {
    const current = get().entities.find((e) => e.id === id);
    if (current) get().updateEntity(id, { fields: { ...current.fields, [key]: value } });
  },

  updateEntity(id, patch) {
    const [entities, updated] = patchById(get().entities, id, patch);
    if (!updated) return;
    set({ entities });
    schedule(`entity:${id}`, () => repo.saveEntity(updated));
  },

  moveEntity(id, refId, position) {
    const before = get().entities.find((e) => e.id === id);
    let changed = planEntityMove(get().entities, id, refId, position);
    if (!changed?.length || !before) return;
    // Inside another entry the folder doesn't count; when taken out of one, it stays in that entry's folder
    changed = changed.map((e) => {
      if (e.id !== id) return e;
      if (e.parentId) return { ...e, folderId: null };
      const oldParent = before.parentId ? get().entities.find((x) => x.id === before.parentId) : undefined;
      return oldParent && !oldParent.parentId ? { ...e, folderId: oldParent.folderId ?? null } : e;
    });
    const byId = new Map(changed.map((e) => [e.id, e]));
    set({ entities: get().entities.map((e) => byId.get(e.id) ?? e) });
    for (const e of changed) schedule(`entity:${e.id}`, () => repo.saveEntity(e));
  },

  async duplicateEntity(id) {
    const e = get().entities.find((x) => x.id === id);
    if (!e) return;
    try {
      const copy = await repo.insertEntity(e.type, `${e.name}${currentDict().common.copySuffix}`, e.parentId, {
        fields: { ...e.fields }, notes: e.notes, sort: e.sort + 0.001, folderId: e.folderId ?? null,
      });
      set({ entities: [...get().entities, copy], selection: { kind: "entity", id: copy.id } });
    } catch (err) { fail(err); }
  },

  async deleteEntity(id) {
    await get().deleteEntities([id]);
  },

  async deleteEntities(ids) {
    const doomed = withDescendants(get().entities, ids);
    if (!doomed.length) return;
    const gone = new Set<string>();
    try {
      // From the leaves upward: that way no child is ever left pointing to a deleted parent
      for (const id of [...doomed].reverse()) {
        pending.delete(`entity:${id}`);
        await repo.removeEntity(id);
        gone.add(id);
      }
    } catch (err) { fail(err); }
    const sel = get().selection;
    set({
      entities: get().entities.filter((e) => !gone.has(e.id)),
      regions: get().regions.filter((r) => !gone.has(r.entityId)),
      relations: get().relations.filter((r) => !gone.has(r.fromId) && !gone.has(r.toId)),
      selection: sel?.kind === "entity" && gone.has(sel.id) ? null : sel,
    });
  },
});
