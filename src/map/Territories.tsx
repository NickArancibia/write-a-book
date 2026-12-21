import { useMemo } from "react";
import { X } from "lucide-react";
import { useApp } from "../store";
import { useT } from "../i18n";
import { bySortThenName, treeOrder } from "../model/ordering";
import type { Entity, Relation } from "../model/types";
import type { SelectOption } from "../ui";
import { AddPicker } from "../components/entity/LinkControls";
import { EntityType } from "../model/entities";
import { RelationKind } from "../model/relations";
import { useEntitiesOfType } from "../hooks/useEntities";

/**
 * A place can belong to several territories (a bridge between two provinces, a mountain range…).
 * The first one is its "parent" (parentId: it nests under it in the sidebar and moves with it on the map);
 * the rest are stored as place → territory relations of this kind.
 */

/** A place's territories, the main one first. */
export function territoriesOf(place: Pick<Entity, "id" | "parentId">, relations: Relation[]): string[] {
  const extra = relations.filter((r) => r.fromId === place.id && r.kind === RelationKind.AlsoIn && r.toId !== place.parentId).map((r) => r.toId);
  return [...(place.parentId ? [place.parentId] : []), ...new Set(extra)];
}

/** Saves a place's list of territories (the first one becomes its parent). */
export function useSetTerritories() {
  const updateEntity = useApp((s) => s.updateEntity);
  const addRelation = useApp((s) => s.addRelation);
  const removeRelation = useApp((s) => s.removeRelation);
  return (placeId: string, ids: string[]) => {
    const { entities, relations } = useApp.getState();
    const place = entities.find((e) => e.id === placeId);
    if (!place) return;
    const [first = null, ...rest] = ids;
    if ((place.parentId ?? null) !== first) updateEntity(placeId, { parentId: first });
    const current = relations.filter((r) => r.fromId === placeId && r.kind === RelationKind.AlsoIn);
    for (const r of current) if (!rest.includes(r.toId)) removeRelation(r.id);
    for (const id of rest) if (!current.some((r) => r.toId === id)) addRelation(placeId, id, RelationKind.AlsoIn);
  };
}

/**
 * Pick one or more territories: pills for the chosen ones and a dropdown to add another.
 * `exclude`: places that can't be picked (the place itself and what it contains, to avoid cycles).
 */
export function TerritoryPicker({ value, onChange, exclude, onOpen }: {
  value: string[];
  onChange: (ids: string[]) => void;
  exclude?: Set<string>;
  /** Click on a chosen territory's name */
  onOpen?: (id: string) => void;
}) {
  const t = useT();
  const places = useEntitiesOfType(EntityType.Place);
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  // Places in tree order (indented), without the already chosen or excluded ones
  const options = useMemo(() => {
    return treeOrder(places, bySortThenName, (p) => !!exclude?.has(p.id))
      .filter(({ node }) => !value.includes(node.id))
      .map(({ node, depth }): SelectOption => ({ value: node.id, label: node.name || t.common.unnamed, depth }));
  }, [places, value, exclude, t]);

  const shown = value.filter((id) => byId.has(id));
  return (
    <div className="territories">
      {shown.length === 0 && <span className="territories__none">{t.map.noTerritory}</span>}
      {shown.map((id) => (
        <span key={id} className="ui-chip territory-chip">
          {onOpen ? (
            <button type="button" className="territory-chip__name" onClick={() => onOpen(id)}>{byId.get(id)!.name || t.common.unnamed}</button>
          ) : (
            <span className="territory-chip__name">{byId.get(id)!.name || t.common.unnamed}</span>
          )}
          <button type="button" className="territory-chip__x" aria-label={t.map.removeTerritory} onClick={() => onChange(value.filter((x) => x !== id))}>
            <X size={12} />
          </button>
        </span>
      ))}
      {options.length > 0 && (
        <div className="territories__add">
          <AddPicker label={shown.length ? t.map.addTerritoryMore : t.map.addTerritory} options={options} onAdd={(id) => onChange([...shown, id])} />
        </div>
      )}
    </div>
  );
}
