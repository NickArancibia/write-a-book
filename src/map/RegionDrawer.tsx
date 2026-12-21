import type { Dispatch, SetStateAction } from "react";
import { ArrowUpLeft, LocateFixed, PenTool, Scissors } from "lucide-react";
import { useApp } from "../store";
import { useT } from "../i18n";
import { bySortThenName } from "../model/ordering";
import { RegionShape, type Entity, type Region, type Relation } from "../model/types";
import { EntityType, EntityField } from "../model/entities";
import { Badge, Button, Drawer, Field, IconPicker, PanelSection, Swatches } from "../ui";
import { DraftInput } from "../editor/DraftInput";
import { LINE_COLORS, MAP_COLORS } from "./palette";
import { PeopleAtPlace } from "./PlaceLinks";
import { PLACE_ICONS, placeIconKey, type Texture } from "./kinds";
import { areasAlongLine } from "./placement";
import { TerritoryPicker, territoriesOf, useSetTerritories } from "./Territories";
import { newSeed } from "./generation";
import { DivideForm } from "./SplitForms";
import type { Dividing } from "./types";

/** Side drawer of a selected place (area, point or line), with the "Dividir" (Split) form when it is open */
export function RegionDrawer({
  region, place, parentRegion, regions, territories, containerParts, textures, isContainer, entities, entityById, relations,
  descendantsOf, editingShape, setEditingShape, dividing, setDividing, onApplyDivide, onPick, onClose, onRemove, commit,
}: {
  region: Region;
  place: Entity;
  /** Region of the place's parent on this map, if drawn */
  parentRegion: Region | undefined;
  /** All regions of the map */
  regions: Region[];
  /** Areas that are territories (not forests, lakes…) */
  territories: Region[];
  containerParts: Map<string, Set<string>>;
  textures: Map<string, Texture>;
  /** The region is drawn as the union of the places it contains */
  isContainer: boolean;
  entities: Entity[];
  entityById: Map<string, Entity>;
  relations: Relation[];
  descendantsOf: (entityId: string) => Set<string>;
  editingShape: boolean;
  setEditingShape: (on: boolean) => void;
  dividing: Dividing | null;
  setDividing: Dispatch<SetStateAction<Dividing | null>>;
  onApplyDivide: () => void;
  /** Select another region of the map */
  onPick: (regionId: string) => void;
  onClose: () => void;
  /** Ask to remove the selection from the map */
  onRemove: () => void;
  commit: (next: Region[]) => void;
}) {
  const t = useT();
  const updateEntity = useApp((s) => s.updateEntity);
  const setEntityField = useApp((s) => s.setEntityField);
  const select = useApp((s) => s.select);
  const setTerritories = useSetTerritories();

  return (
    <Drawer
      closeLabel={t.find.close}
      onClose={onClose}
      eyebrow={
        <span className="drawer-eyebrow">
          <Badge>{place.fields.kind || t.types.place.label}</Badge>
          {parentRegion && (
            <button type="button" className="drawer-parent" onClick={() => onPick(parentRegion.id)}>
              <ArrowUpLeft size={13} /> {entityById.get(parentRegion.entityId)?.name || t.common.unnamed}
            </button>
          )}
        </span>
      }
      title={
        <DraftInput
          key={place.id}
          variant="bare"
          className="drawer-title-input"
          value={place.name}
          placeholder={t.types.place.namePlaceholder}
          onCommit={(name) => updateEntity(place.id, { name })}
        />
      }
      footer={dividing ? undefined : (
        <>
          {!isContainer && region.shape !== RegionShape.Point && (
            <Button size="sm" variant={editingShape ? "primary" : "secondary"} icon={<PenTool size={14} />} onClick={() => setEditingShape(!editingShape)}>
              {editingShape ? t.map.doneEditing : t.map.editShape}
            </Button>
          )}
          <Button size="sm" onClick={() => select({ kind: "entity", id: place.id })}>{t.map.openEntry}</Button>
          {!isContainer && region.shape === RegionShape.Area && !textures.has(region.id) && <Button size="sm" icon={<Scissors size={14} />} onClick={() => setDividing({ n: 6, prefix: t.map.partPrefixDefault, seed: newSeed(), borders: "mid", even: true })}>
            {t.map.divide}
          </Button>}
          <span style={{ flex: 1 }} />
          <Button size="sm" variant="quiet-danger" onClick={onRemove}>{t.map.removeFromMap}</Button>
        </>
      )}
    >
      {dividing ? (
        <DivideForm dividing={dividing} setDividing={setDividing} onApply={onApplyDivide} />
      ) : (
        <>
          {region.shape !== RegionShape.Line && (
            <PanelSection title={t.map.insidePlace}>
              <TerritoryPicker
                value={territoriesOf(place, relations)}
                exclude={descendantsOf(place.id)}
                onChange={(ids) => setTerritories(place.id, ids)}
                onOpen={(eid) => {
                  const r = regions.find((x) => x.entityId === eid && x.shape !== RegionShape.Text);
                  if (r) onPick(r.id);
                  else select({ kind: "entity", id: eid });
                }}
              />
            </PanelSection>
          )}
          <PanelSection title={t.map.people}>
            <PeopleAtPlace placeId={place.id} />
          </PanelSection>
          <ChildPlaces placeId={place.id} entities={entities} regions={regions} onPick={onPick} />
          {region.shape === RegionShape.Line && (
            <PassesThrough line={region} territories={territories} containerParts={containerParts} entityById={entityById} onPick={onPick} />
          )}
          {(region.shape !== RegionShape.Area || textures.has(region.id)) && (
            <div className="place-kind-row">
              <Field label={t.map.kindField}>
                <DraftInput
                  key={place.id}
                  value={place.fields.kind ?? ""}
                  onCommit={(kindLabel) => setEntityField(place.id, EntityField.Kind, kindLabel)}
                />
              </Field>
              {(region.shape === RegionShape.Point || textures.has(region.id)) && (
                <Field as="div" label={t.map.icon}>
                  <IconPicker
                    ariaLabel={t.map.icon}
                    icons={PLACE_ICONS}
                    value={placeIconKey(place)}
                    onChange={(icon) => setEntityField(place.id, EntityField.Icon, icon)}
                  />
                </Field>
              )}
            </div>
          )}
          {region.shape !== RegionShape.Point && !textures.has(region.id) && (
            <PanelSection title={t.map.color}>
              <Swatches
                ariaLabel={t.map.color}
                value={region.color}
                colors={region.shape === "line"
                  ? LINE_COLORS.map((c) => ({ value: c, label: c }))
                  : MAP_COLORS.map((c) => ({ value: c.value, label: t.map.colors[c.name] }))}
                onChange={(color) => commit(regions.map((r) => (r.id === region.id ? { ...r, color } : r)))}
              />
            </PanelSection>
          )}
          {region.labelAt && (
            <Button size="sm" variant="ghost" icon={<LocateFixed size={14} />}
              onClick={() => commit(regions.map((r) => (r.id === region.id ? { ...r, labelAt: undefined } : r)))}>
              {t.map.recenterLabel}
            </Button>
          )}
        </>
      )}
    </Drawer>
  );
}

/** Places inside this one: chips that select them on the map (or open the entry if not drawn) */
function ChildPlaces({ placeId, entities, regions, onPick }: {
  placeId: string; entities: Entity[]; regions: Region[]; onPick: (regionId: string) => void;
}) {
  const t = useT();
  const select = useApp((s) => s.select);
  const children = entities.filter((e) => e.type === EntityType.Place && e.parentId === placeId).sort(bySortThenName);
  if (!children.length) return null;
  return (
    <PanelSection title={t.map.contains}>
      <div className="chips">
        {children.map((c) => {
          const r = regions.find((x) => x.entityId === c.id);
          return (
            <button key={c.id} type="button" className="ui-chip" onClick={() => (r ? onPick(r.id) : select({ kind: "entity", id: c.id }))}>
              {r && <span className="chip-dot" style={{ background: r.color }} />}
              <span>{c.name || t.common.unnamed}</span>
            </button>
          );
        })}
      </div>
    </PanelSection>
  );
}

/** Territories a river or road crosses (computed from the geometry) */
function PassesThrough({ line, territories, containerParts, entityById, onPick }: {
  line: Region;
  territories: Region[];
  containerParts: Map<string, Set<string>>;
  entityById: Map<string, Entity>;
  onPick: (regionId: string) => void;
}) {
  const t = useT();
  const along = areasAlongLine(line.points, territories, new Set(containerParts.keys()));
  return along.length > 0 ? (
    <PanelSection title={t.map.passesThrough}>
      <div className="chips">
        {along.map((r) => (
          <button key={r.id} type="button" className="ui-chip" onClick={() => onPick(r.id)}>
            <span className="chip-dot" style={{ background: r.color }} />
            <span>{entityById.get(r.entityId)?.name || t.common.unnamed}</span>
          </button>
        ))}
      </div>
    </PanelSection>
  ) : null;
}
