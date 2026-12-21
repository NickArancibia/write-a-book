/* Maps slice: maps and their regions (draw, split, add a region with a new or existing place),
   and the "open the map for this place" request. */

import { currentDict } from "../i18n";
import * as repo from "../data/repo";
import { RegionShape, type Entity, type Region } from "../model/types";
import { EntityType } from "../model/entities";
import { insertNear, nextSort } from "../model/ordering";
import { nowIso } from "../lib/time";
import { patchById } from "./saveQueue";
import type { MapsSlice, SliceCreator } from "./types";

export const createMapsSlice: SliceCreator<MapsSlice> = (set, get, { schedule, fail, pending }) => ({
  maps: [],
  regions: [],
  mapIntent: null,

  async openMapFor(placeId) {
    // If it's already drawn, show it; otherwise open the most recent map (or a new one) ready to place it
    const region = get().regions.find((r) => r.entityId === placeId);
    if (region) {
      set({ mapIntent: { mapId: region.mapId, region: region.id }, selection: { kind: "map", id: region.mapId } });
      return;
    }
    let map = [...get().maps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (!map) {
      await get().createMap();
      map = get().maps[get().maps.length - 1];
    }
    if (map) set({ mapIntent: { mapId: map.id, place: placeId }, selection: { kind: "map", id: map.id } });
  },

  clearMapIntent() {
    set({ mapIntent: null });
  },

  async createMap() {
    try {
      const sort = nextSort(get().maps);
      const m = await repo.insertMap(currentDict().map.defaultName(get().maps.length + 1), sort);
      set({ maps: [...get().maps, m], selection: { kind: "map", id: m.id } });
    } catch (err) { fail(err); }
  },

  updateMap(id, patch) {
    const [maps, updated] = patchById(get().maps, id, patch);
    if (!updated) return;
    set({ maps });
    schedule(`map:${id}`, () => repo.saveMap(updated));
  },

  async deleteMap(id) {
    try {
      pending.delete(`map:${id}`);
      await repo.removeMap(id);
      const sel = get().selection;
      set({
        maps: get().maps.filter((m) => m.id !== id),
        regions: get().regions.filter((r) => r.mapId !== id),
        selection: sel?.kind === "map" && sel.id === id ? null : sel,
      });
    } catch (err) { fail(err); }
  },

  moveMap(id, refId, position) {
    const all = [...get().maps].sort((a, b) => a.sort - b.sort);
    const moving = all.find((m) => m.id === id);
    if (!moving || id === refId) return;
    const rest = insertNear(all.filter((m) => m.id !== id), refId, moving, position);
    const next = rest.map((m, i) => (m.sort === i + 1 ? m : { ...m, sort: i + 1 }));
    set({ maps: next });
    for (const m of next) if (all.find((x) => x.id === m.id)!.sort !== m.sort) schedule(`map:${m.id}`, () => repo.saveMap(m));
  },

  setMapRegions(mapId, next) {
    const current = get().regions.filter((r) => r.mapId === mapId);
    const nextIds = new Set(next.map((r) => r.id));
    for (const r of current) {
      if (!nextIds.has(r.id)) {
        pending.delete(`region:${r.id}`);
        schedule(`region-del:${r.id}`, () => repo.removeRegion(r.id));
      }
    }
    for (const r of next) {
      const before = current.find((c) => c.id === r.id);
      if (
        !before || before.color !== r.color || before.entityId !== r.entityId || JSON.stringify(before.points) !== JSON.stringify(r.points)
        || before.text !== r.text || JSON.stringify(before.props) !== JSON.stringify(r.props)
        || JSON.stringify(before.labelAt) !== JSON.stringify(r.labelAt)
      ) {
        pending.delete(`region-del:${r.id}`);
        schedule(`region:${r.id}`, () => repo.upsertRegion(r));
      }
    }
    const stamp = nowIso();
    set({
      regions: [...get().regions.filter((r) => r.mapId !== mapId), ...next],
      maps: get().maps.map((m) => (m.id === mapId ? { ...m, updatedAt: stamp } : m)),
    });
    schedule(`map-touch:${mapId}`, () => repo.touchMap(mapId));
  },

  async addRegion(mapId, points, color, place, shape: RegionShape = RegionShape.Area) {
    try {
      let entityId: string;
      if ("id" in place) {
        entityId = place.id;
      } else {
        const siblings = get().entities.filter((x) => x.type === EntityType.Place && x.parentId === place.parentId);
        const e = await repo.insertEntity(EntityType.Place, place.name, place.parentId, {
          sort: nextSort(siblings), fields: place.fields,
        });
        set({ entities: [...get().entities, e] });
        entityId = e.id;
      }
      const region: Region = { id: repo.newId(), mapId, entityId, points, color, shape };
      get().setMapRegions(mapId, [...get().regions.filter((r) => r.mapId === mapId), region]);
      return region;
    } catch (err) { fail(err); return null; }
  },

  async splitRegion(regionId, cells, prefix, colors) {
    const parent = get().regions.find((r) => r.id === regionId);
    if (!parent) return;
    try {
      const existing = get().entities.filter((x) => x.type === EntityType.Place && x.parentId === parent.entityId);
      let sort = Math.max(0, ...existing.map((x) => x.sort));
      const created: Entity[] = [];
      const newRegions: Region[] = [];
      for (let i = 0; i < cells.length; i++) {
        const e = await repo.insertEntity(EntityType.Place, `${prefix} ${existing.length + i + 1}`.trim(), parent.entityId, {
          fields: prefix ? { kind: prefix } : {}, sort: ++sort,
        });
        created.push(e);
        newRegions.push({ id: repo.newId(), mapId: parent.mapId, entityId: e.id, points: cells[i], color: colors[i] ?? "", shape: RegionShape.Area });
      }
      set({ entities: [...get().entities, ...created] });
      get().setMapRegions(parent.mapId, [...get().regions.filter((r) => r.mapId === parent.mapId), ...newRegions]);
    } catch (err) { fail(err); }
  },
});
