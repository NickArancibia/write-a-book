import { useMemo, useState } from "react";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { useApp } from "../../store";
import { ENTITY_TYPES, EntityType, EntityField, type FieldKey } from "../../model/entities";
import { useLocale, useT } from "../../i18n";
import type { Entity } from "../../model/types";
import { RichText } from "../../editor/RichText";
import { DraftInput } from "../../editor/DraftInput";
import { FindProvider } from "../../editor/FindContext";
import { FindBar } from "../../editor/FindBar";
import { PeopleAtPlace, PlacesOfPerson } from "../../map/PlaceLinks";
import { TerritoryPicker, territoriesOf, useSetTerritories } from "../../map/Territories";
import { treeOrder, withDescendants } from "../../model/ordering";
import { PersonRelations } from "./PersonRelations";
import { EventLinks, EventsOf } from "./EventLinks";
import { PLACE_ICONS, entityIcon, placeIconKey } from "../../map/kinds";
import {
  Badge, Button, Chip, ConfirmDialog, Field, IconButton, IconPicker, Select, type SelectOption,
} from "../../ui";

export function EntityEditor({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const entity = useApp((s) => s.entities.find((e) => e.id === id));
  const entities = useApp((s) => s.entities);
  const updateEntity = useApp((s) => s.updateEntity);
  const setEntityField = useApp((s) => s.setEntityField);
  const relations = useApp((s) => s.relations);
  const setTerritories = useSetTerritories();
  const deleteEntity = useApp((s) => s.deleteEntity);
  const createEntity = useApp((s) => s.createEntity);
  const select = useApp((s) => s.select);
  const openMapFor = useApp((s) => s.openMapFor);
  const onMap = useApp((s) => s.regions.some((r) => r.entityId === id));
  const [confirming, setConfirming] = useState(false);

  // Options for "Forma parte de" (Part of): same type, in tree order, excluding the entry and its descendants (avoids cycles)
  const parentOptions = useMemo<SelectOption[]>(() => {
    if (!entity || !ENTITY_TYPES[entity.type].nestable) return [];
    const sameType = entities.filter((e) => e.type === entity.type);
    const byName = (a: Entity, b: Entity) => a.name.localeCompare(b.name, locale);
    return [
      { value: "", label: t.entity.none, muted: true },
      ...treeOrder(sameType, byName, (e) => e.id === entity.id)
        .map(({ node, depth }) => ({ value: node.id, label: node.name || t.common.unnamed, depth })),
    ];
  }, [entities, entity, locale, t]);

  if (!entity) return null;
  const def = ENTITY_TYPES[entity.type];
  const Icon = entityIcon(entity);
  const text = t.types[entity.type];
  const fieldText = t.fields[entity.type];
  const children = entities.filter((e) => e.parentId === entity.id);
  // Reads the fields from the current state: several editors may deliver at once (e.g. when switching entries)
  const entityId = entity.id;
  const setField = (key: FieldKey, value: string) => setEntityField(entityId, key, value);

  // The events' "Dónde" (Where) field was replaced by participants: only shown if it already had something written
  const shortFields = def.fields.filter((f) => f.kind === "text"
    && !(entity.type === EntityType.Event && f.key === EntityField.Location && !entity.fields.location));
  const longFields = def.fields.filter((f) => f.kind === "long");

  return (
    <FindProvider>
    <div className="editor-page" key={entity.id}>
      <FindBar />
      <header className="page-head">
        <Badge icon={<Icon size={12} strokeWidth={2.4} />}>{text.label}</Badge>
        <div className="page-head__actions">
          {entity.type === EntityType.Place && (
            <Button size="sm" variant="ghost" icon={<MapPin size={14} />} onClick={() => void openMapFor(entity.id)}>
              {onMap ? t.map.showOnMap : t.map.placeOnMap}
            </Button>
          )}
          <IconButton label={t.entity.delete} tone="danger" icon={<Trash2 size={16} />} onClick={() => setConfirming(true)} />
        </div>
      </header>

      <DraftInput
        variant="display"
        className="page-title"
        placeholder={text.namePlaceholder}
        value={entity.name}
        autoFocus={entity.name === ""}
        onCommit={(name) => updateEntity(entityId, { name })}
      />

      <div className="form-stack">
        {/* A place can belong to several territories (a bridge between two provinces) */}
        {entity.type === EntityType.Place ? (
          <Field as="div" label={t.entity.partOf}>
            <TerritoryPicker
              value={territoriesOf(entity, relations)}
              exclude={new Set(withDescendants(entities, [entity.id]))}
              onChange={(ids) => setTerritories(entity.id, ids)}
              onOpen={(pid) => select({ kind: "entity", id: pid })}
            />
          </Field>
        ) : def.nestable && (
          <Field label={t.entity.partOf} className="form-narrow">
            <Select
              value={entity.parentId ?? ""}
              options={parentOptions}
              searchPlaceholder={t.sidebar.search}
              onChange={(v) => updateEntity(entity.id, { parentId: v || null })}
            />
          </Field>
        )}

        {shortFields.length > 0 && (
          <div className="form-grid">
            {shortFields.map((f) => (
              <Field key={f.key} label={fieldText[f.key]?.label ?? f.key}>
                <DraftInput
                  data-field={f.key}
                  value={entity.fields[f.key] ?? ""}
                  placeholder={fieldText[f.key]?.placeholder}
                  onCommit={(v) => setField(f.key, v)}
                />
              </Field>
            ))}
            {entity.type === EntityType.Place && (
              <Field as="div" label={t.map.icon}>
                <IconPicker
                  ariaLabel={t.map.icon}
                  icons={PLACE_ICONS}
                  value={placeIconKey(entity)}
                  onChange={(icon) => setField(EntityField.Icon, icon)}
                />
              </Field>
            )}
          </div>
        )}

        {longFields.map((f) => (
          <Field as="div" key={f.key} label={fieldText[f.key]?.label ?? f.key}>
            <RichText
              ownerId={entity.id}
              field={f.key}
              value={entity.fields[f.key] ?? ""}
              placeholder={fieldText[f.key]?.placeholder}
              onChange={(v) => setField(f.key, v)}
            />
          </Field>
        ))}

        {entity.type === EntityType.Place && (
          <section className="entity-links">
            <h4 className="section-label">{t.map.people}</h4>
            <PeopleAtPlace placeId={entity.id} />
          </section>
        )}
        {entity.type === EntityType.Character && (
          <section className="entity-links">
            <h4 className="section-label">{t.people.section}</h4>
            <PersonRelations personId={entity.id} />
          </section>
        )}
        {entity.type === EntityType.Character && (
          <section className="entity-links">
            <h4 className="section-label">{t.map.places}</h4>
            <PlacesOfPerson personId={entity.id} />
          </section>
        )}
        {entity.type === EntityType.Event ? <EventLinks eventId={entity.id} /> : <EventsOf entityId={entity.id} />}

        <Field as="div" label={t.entity.freeNotes} className="notes-field">
          <RichText
            ownerId={entity.id}
            field="notes"
            value={entity.notes}
            placeholder={t.entity.freeNotesPlaceholder}
            onChange={(v) => updateEntity(entity.id, { notes: v })}
          />
        </Field>

        {def.nestable && (
          <section className="children">
            <h4 className="section-label">{t.entity.contains}</h4>
            <div className="chips">
              {children.map((c) => (
                <Chip key={c.id} icon={<Icon size={13} />} onClick={() => select({ kind: "entity", id: c.id })}>
                  {c.name || t.common.unnamed}
                </Chip>
              ))}
              <Chip variant="add" icon={<Plus size={13} />} onClick={() => createEntity(entity.type, entity.id)}>
                {text.addInside}
              </Chip>
            </div>
          </section>
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          title={t.entity.confirmTitle}
          message={t.common.deleteForever(entity.name || t.common.unnamed)}
          confirmLabel={t.common.delete}
          cancelLabel={t.common.cancel}
          danger
          onCancel={() => setConfirming(false)}
          onConfirm={() => { setConfirming(false); void deleteEntity(entity.id); }}
        />
      )}
    </div>
    </FindProvider>
  );
}
