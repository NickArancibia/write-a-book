import { useMemo } from "react";
import { useApp } from "../store";
import type { EntityType } from "../model/entities";
import type { Entity } from "../model/types";

/** All entries by id (recomputed only when the entries change). */
export function useEntityById(): Map<string, Entity> {
  const entities = useApp((s) => s.entities);
  return useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
}

/** Entries of one type, in their stored order. */
export function useEntitiesOfType(type: EntityType): Entity[] {
  const entities = useApp((s) => s.entities);
  return useMemo(() => entities.filter((e) => e.type === type), [entities, type]);
}

/** Entries of one type by id. */
export function useEntitiesOfTypeById(type: EntityType): Map<string, Entity> {
  const ofType = useEntitiesOfType(type);
  return useMemo(() => new Map(ofType.map((e) => [e.id, e])), [ofType]);
}
