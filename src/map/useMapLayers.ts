import { useCallback, useMemo } from "react";
import { withDescendants } from "../model/ordering";
import { RegionShape, type Entity, type Region } from "../model/types";
import { placeIcon, textureOf, type Texture } from "./kinds";

/** What the canvas needs to know about a map's regions besides their geometry. */
export function useMapLayers(regions: Region[], entities: Entity[], entityById: Map<string, Entity>) {
  const names = useMemo(() => new Map(regions.map((r) => [r.entityId, entityById.get(r.entityId)?.name ?? ""])), [regions, entityById]);
  const icons = useMemo(
    () => new Map(regions.filter((r) => r.shape === RegionShape.Point).map((r) => [r.entityId, placeIcon(entityById.get(r.entityId) ?? { fields: {} })])),
    [regions, entityById],
  );
  const areas = useMemo(() => regions.filter((r) => r.shape === RegionShape.Area), [regions]);
  // Natural areas (forests, lakes): drawn with a texture and are NOT territories
  const textures = useMemo(() => {
    const out = new Map<string, Texture>();
    for (const r of areas) { const tx = textureOf(entityById.get(r.entityId)); if (tx) out.set(r.id, tx); }
    return out;
  }, [areas, entityById]);
  const territories = useMemo(() => areas.filter((r) => !textures.has(r.id)), [areas, textures]);
  // Places contained in each place (children, grandchildren…)
  const descendantsOf = useCallback((entityId: string) => new Set(withDescendants(entities, [entityId])), [entities]);

  // Containers: regions whose place has other places drawn on this map.
  // They are drawn as the union of their "leaf" parts, not with their stored shape.
  const containerParts = useMemo(() => {
    const out = new Map<string, Set<string>>();
    // Only areas count: a city inside a province doesn't turn it into an outline
    const regionsByEntity = new Map(territories.map((r) => [r.entityId, r]));
    const hasChildRegion = (eid: string) => entities.some((e) => e.parentId === eid && regionsByEntity.has(e.id));
    for (const r of territories) {
      if (!hasChildRegion(r.entityId)) continue;
      const desc = descendantsOf(r.entityId);
      desc.delete(r.entityId);
      const leaves = territories.filter((x) => desc.has(x.entityId) && !hasChildRegion(x.entityId)).map((x) => x.id);
      if (leaves.length) out.set(r.id, new Set(leaves));
    }
    return out;
  }, [territories, entities, descendantsOf]);

  return { names, icons, areas, textures, territories, descendantsOf, containerParts };
}

/** The selection and everything it contains (on this map): transformed together */
export function useGroupIds(selectedIds: Set<string>, regions: Region[], descendantsOf: (entityId: string) => Set<string>) {
  return useMemo(() => {
    const ids = new Set<string>();
    const out = new Set<string>();
    for (const r of regions) {
      if (!selectedIds.has(r.id)) continue;
      if (r.shape === RegionShape.Text) out.add(r.id);
      else descendantsOf(r.entityId).forEach((x) => ids.add(x));
    }
    for (const r of regions) if (r.shape !== RegionShape.Text && ids.has(r.entityId)) out.add(r.id);
    return out;
  }, [selectedIds, regions, descendantsOf]);
}
