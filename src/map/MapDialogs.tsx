import { useMemo, useState } from "react";
import { useApp } from "../store";
import { useT } from "../i18n";
import { bySortThenName, treeOrder, withDescendants } from "../model/ordering";
import { RegionShape, type Entity, type Region } from "../model/types";
import { EntityType } from "../model/entities";
import { useEntitiesOfType } from "../hooks/useEntities";
import { Button, Field, Modal, Select, TextInput, type SelectOption } from "../ui";
import { anchorOf, labelPoint, type Pt } from "./geometry";
import { kindFromLabel } from "./kinds";
import { areasNear, suggestParent } from "./placement";
import { TerritoryPicker } from "./Territories";
import type { ActiveKind, PlaceShape } from "./types";

/* ---------- New region dialog ---------- */

/** An existing place to draw, or a new one; also: other territories it belongs to, besides the main one (parentId) */
export type NewPlace = { id: string } | { name: string; parentId: string | null; also: string[] };

/** "Puente 3" (Bridge 3): the next free "<kind> <n>" name for a place of that kind ("" without a kind) */
function defaultKindName(kind: ActiveKind | null, places: Entity[]) {
  if (!kind) return "";
  const kindLabel = kind.label.trim().toLowerCase();
  const names = new Set(places.map((p) => p.name.trim().toLowerCase()));
  let n = places.filter((p) => p.fields.kind?.trim().toLowerCase() === kindLabel).length + 1;
  while (names.has(`${kindLabel} ${n}`)) n++;
  return `${kind.label} ${n}`;
}

export function NewRegionDialog({ points, shape, kind, regions, nearRadius, onCancel, onCreate }: {
  points: Pt[];
  shape: PlaceShape;
  kind: ActiveKind | null;
  /** Map areas (to suggest which place it falls inside) */
  regions: Region[];
  /** Distance to a border to also suggest the neighboring territory (bridges) */
  nearRadius: number;
  onCancel: () => void;
  onCreate: (place: NewPlace) => void;
}) {
  const t = useT();
  const entities = useApp((s) => s.entities);
  const places = useEntitiesOfType(EntityType.Place);

  // Where it falls: the smallest area containing it (a line: whatever contains it entirely).
  // A bridge on a border falls in both territories.
  const suggested = useMemo(() => {
    if (shape === "point" && kind && kindFromLabel(kind.label)?.id === "bridge") return areasNear(points[0], regions, entities, nearRadius);
    const anchor = shape === "area" ? labelPoint(points) : anchorOf(shape, points);
    const p = suggestParent(points, shape, anchor, regions, entities);
    return p ? [p] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, shape, regions]);

  const [name, setName] = useState("");
  const [parents, setParents] = useState<string[]>(suggested);
  const [existing, setExisting] = useState("");
  // Without a name, a place of a known kind is called "Puente 3" (Bridge 3) (useful when placing several in a row)
  const defaultName = useMemo(() => defaultKindName(kind, places), [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const tree = useMemo(
    () => treeOrder(places, bySortThenName).map(({ node, depth }) => ({ id: node.id, name: node.name || t.common.unnamed, depth })),
    [places, t],
  );

  const onMap = new Set(regions.map((r) => r.entityId));
  const existingOptions: SelectOption[] = [
    { value: "", label: t.map.pickPlace, muted: true },
    ...tree.filter((p) => !onMap.has(p.id)).map((p) => ({ value: p.id, label: p.name, depth: p.depth })),
  ];
  const canCreate = !!existing || name.trim().length > 0 || !!defaultName;
  const submit = () => {
    if (!canCreate) return;
    const [parentId = null, ...also] = parents;
    onCreate(existing ? { id: existing } : { name: name.trim() || defaultName, parentId, also });
  };

  return (
    <Modal
      title={kind ? t.map.newPlaceTitle(kind.label) : t.map.newRegionTitle}
      onClose={onCancel}
      actions={
        <>
          <Button variant="ghost" onClick={onCancel}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={submit} disabled={!canCreate}>{t.map.create}</Button>
        </>
      }
    >
      <div className="new-region">
        <div className={`new-region__block ${existing ? "is-off" : ""}`}>
          <Field label={t.map.newPlaceName}>
            <TextInput
              autoFocus
              value={name}
              placeholder={defaultName || t.map.newPlacePlaceholder}
              disabled={!!existing}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
            />
          </Field>
          <Field as="div" label={t.map.insidePlace}>
            <TerritoryPicker value={parents} onChange={setParents} />
          </Field>
        </div>
        {existingOptions.length > 1 && (
          <>
            <h4 className="section-label">{t.map.orExisting}</h4>
            <Select value={existing} options={existingOptions} onChange={setExisting} searchPlaceholder={t.sidebar.search} />
          </>
        )}
      </div>
    </Modal>
  );
}

/* ---------- Remove / delete the selection ---------- */

/**
 * Confirms removing the selected places from the map (keeping their entries) or deleting them.
 * Free texts in the selection go away in both cases.
 */
export function RemovePlacesDialog({ regions, selectedIds, onCancel, onRemove, onDelete }: {
  regions: Region[];
  selectedIds: Set<string>;
  onCancel: () => void;
  /** Remove from the map only (the entries stay) */
  onRemove: () => void;
  /** Delete the places' entries (and remove the selected texts) */
  onDelete: (placeIds: string[], textIds: Set<string>) => void;
}) {
  const t = useT();
  const entities = useApp((s) => s.entities);
  const placeIds = [...new Set(regions.filter((r) => selectedIds.has(r.id) && r.shape !== RegionShape.Text).map((r) => r.entityId))];
  const textIds = new Set(regions.filter((r) => selectedIds.has(r.id) && r.shape === RegionShape.Text).map((r) => r.id));
  const contained = withDescendants(entities, placeIds).length - placeIds.length;
  return (
    <Modal
      title={t.map.deleteTitle(placeIds.length)}
      onClose={onCancel}
      actions={
        <>
          <Button variant="ghost" onClick={onCancel}>{t.common.cancel}</Button>
          <Button onClick={onRemove}>
            {t.map.onlyRemove}
          </Button>
          <Button variant="danger" autoFocus onClick={() => onDelete(placeIds, textIds)}>
            {t.map.deletePlace}
          </Button>
        </>
      }
    >
      <p>{t.map.deleteBody(contained)}</p>
    </Modal>
  );
}
