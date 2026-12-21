import { useMemo } from "react";
import { CornerDownRight, MapPin } from "lucide-react";
import { useApp } from "../store";
import { useLocale, useT } from "../i18n";
import { bySortThenName, treeOrder, withDescendants } from "../model/ordering";
import type { Relation } from "../model/types";
import { Avatar, type SelectOption } from "../ui";
import { RoleField } from "../components/entity/RoleField";
import { AddPicker, LinkName, RemoveLink } from "../components/entity/LinkControls";
import { EntityType } from "../model/entities";
import { PLACE_LINK_KINDS, RelationKind, isPlaceLinkKind, placeLinksTo, type PlaceLinkKind } from "../model/relations";
import { useEntitiesOfType, useEntityById } from "../hooks/useEntities";

/** Short text for a link ("Vive aquí" (Lives here), or the written reason if it is "Otro" (Other)). */
export function useRelationLabel() {
  const t = useT();
  return (r: Relation, perspective: "place" | "person" = "place") =>
    r.kind === RelationKind.Other && r.note.trim() ? r.note.trim() : perspective === "person" ? t.rel.person[r.kind as PlaceLinkKind] : t.rel[r.kind as PlaceLinkKind];
}

/** Characters linked to a place (map panel and the place's entry). */
export function PeopleAtPlace({ placeId }: { placeId: string }) {
  const t = useT();
  const locale = useLocale();
  const entities = useApp((s) => s.entities);
  const relations = useApp((s) => s.relations);
  const addRelation = useApp((s) => s.addRelation);
  const updateRelation = useApp((s) => s.updateRelation);
  const label = useRelationLabel();

  const byId = useEntityById();
  const isPerson = (id: string) => byId.get(id)?.type === EntityType.Character;
  const links = placeLinksTo(relations, new Set([placeId]), isPerson);

  // Characters of the places it contains (provinces, cities…): shown here as well
  const inherited = useMemo(() => {
    const places = entities.filter((e) => e.type === EntityType.Place);
    const inside = new Set(withDescendants(places, [placeId]).filter((id) => id !== placeId));
    const direct = new Set(links.map((l) => l.fromId));
    return placeLinksTo(relations, inside, isPerson).filter((r) => !direct.has(r.fromId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entities, relations, placeId, links.length]);

  const kindOptions: SelectOption[] = PLACE_LINK_KINDS.map((k) => ({ value: k, label: k === RelationKind.Other ? `${t.rel[k]}…` : t.rel[k] }));
  const addOptions: SelectOption[] = entities
    .filter((p) => p.type === EntityType.Character && !links.some((l) => l.fromId === p.id))
    .sort((a, b) => (a.name || "￿").localeCompare(b.name || "￿", locale))
    .map((p) => ({ value: p.id, label: p.name || t.common.unnamed }));

  return (
    <div className="link-list">
      {links.length === 0 && inherited.length === 0 && <p className="link-empty">{t.map.noPeople}</p>}
      {links.map((l) => {
        const p = byId.get(l.fromId)!;
        return (
          <div key={l.id} className="link-block">
            <div className="link-row">
              <Avatar name={p.name || "?"} />
              <LinkName to={{ kind: "entity", id: p.id }}>{p.name || t.common.unnamed}</LinkName>
              <div className="link-kind">
                <RoleField value={l.kind} options={kindOptions} otherValue={RelationKind.Other} note={l.note} placeholder={t.map.otherReason} ariaLabel={t.rel.lives_in}
                  onChange={(v) => updateRelation(l.id, { kind: v as PlaceLinkKind })} onNote={(note) => updateRelation(l.id, { note })} />
              </div>
              <RemoveLink relationId={l.id} label={t.rel.remove} />
            </div>
          </div>
        );
      })}
      {addOptions.length > 0 && (
        <div className="link-add">
          <AddPicker label={t.map.addPerson} options={addOptions} onAdd={(id) => addRelation(id, placeId, RelationKind.LivesIn)} />
        </div>
      )}
      {inherited.length > 0 && (
        <div className="link-inherited">
          <h5>{t.map.inherited}</h5>
          {inherited.map((r) => {
            const person = byId.get(r.fromId)!;
            const place = byId.get(r.toId);
            return (
              <div key={r.id} className="link-row link-row--inherited">
                <Avatar name={person.name || "?"} size={22} />
                <LinkName to={{ kind: "entity", id: person.id }}>{person.name || t.common.unnamed}</LinkName>
                <span className="link-via"><CornerDownRight size={12} /> {place?.name || t.common.unnamed} · {label(r)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Places linked to a character (the character's entry). */
export function PlacesOfPerson({ personId }: { personId: string }) {
  const t = useT();
  const relations = useApp((s) => s.relations);
  const addRelation = useApp((s) => s.addRelation);
  const updateRelation = useApp((s) => s.updateRelation);

  const places = useEntitiesOfType(EntityType.Place);
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const links = relations.filter((r) => r.fromId === personId && byId.has(r.toId) && isPlaceLinkKind(r.kind));
  const kindOptions: SelectOption[] = PLACE_LINK_KINDS.map((k) => ({ value: k, label: k === RelationKind.Other ? `${t.rel.person[k]}…` : t.rel.person[k] }));

  // Places in tree order (indented), without the already linked ones
  const addOptions = useMemo(() => {
    return treeOrder(places, bySortThenName)
      .filter(({ node }) => !links.some((l) => l.toId === node.id))
      .map(({ node, depth }): SelectOption => ({ value: node.id, label: node.name || t.common.unnamed, depth }));
  }, [places, links, t]);

  return (
    <div className="link-list">
      {links.length === 0 && <p className="link-empty">{t.map.noPlaces}</p>}
      {links.map((l) => {
        const p = byId.get(l.toId)!;
        return (
          <div key={l.id} className="link-block">
            <div className="link-row">
              <div className="link-kind link-kind--lead">
                <RoleField value={l.kind} options={kindOptions} otherValue={RelationKind.Other} note={l.note} placeholder={t.map.otherReason} ariaLabel={t.rel.lives_in}
                  onChange={(v) => updateRelation(l.id, { kind: v as PlaceLinkKind })} onNote={(note) => updateRelation(l.id, { note })} />
              </div>
              <LinkName to={{ kind: "entity", id: p.id }}>
                <MapPin size={13} /> {p.name || t.common.unnamed}
              </LinkName>
              <RemoveLink relationId={l.id} label={t.rel.remove} />
            </div>
          </div>
        );
      })}
      {addOptions.length > 0 && (
        <div className="link-add">
          <AddPicker label={t.map.addPlace} options={addOptions} onAdd={(id) => addRelation(personId, id, RelationKind.LivesIn)} />
        </div>
      )}
    </div>
  );
}
