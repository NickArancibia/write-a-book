/* Relations slice: links between entries (kinship, place links, event participants…). */

import * as repo from "../data/repo";
import type { Relation } from "../model/types";
import type { RelationsSlice, SliceCreator } from "./types";

export const createRelationsSlice: SliceCreator<RelationsSlice> = (set, get, { schedule, pending }) => ({
  relations: [],

  addRelation(fromId, toId, kind) {
    const r: Relation = { id: repo.newId(), fromId, toId, kind, note: "" };
    set({ relations: [...get().relations, r] });
    schedule(`relation:${r.id}`, () => repo.upsertRelation(r));
  },

  updateRelation(id, patch) {
    let updated: Relation | undefined;
    set({ relations: get().relations.map((r) => (r.id === id ? (updated = { ...r, ...patch }) : r)) });
    if (updated) {
      const snapshot = updated;
      schedule(`relation:${id}`, () => repo.upsertRelation(snapshot));
    }
  },

  removeRelation(id) {
    pending.delete(`relation:${id}`);
    set({ relations: get().relations.filter((r) => r.id !== id) });
    schedule(`relation-del:${id}`, () => repo.removeRelation(id));
  },
});
