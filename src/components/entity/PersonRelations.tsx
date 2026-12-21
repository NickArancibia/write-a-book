import { useState } from "react";
import { CornerDownRight, Network } from "lucide-react";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import { ROLES, inferredSiblings, isPersonRelation, otherOf, relationFor, roleOf, Role } from "../../model/kinship";
import { Avatar, Button, Select, type SelectOption } from "../../ui";
import { RoleField } from "./RoleField";
import { AddPicker, LinkName, RemoveLink } from "./LinkControls";
import { EntityType } from "../../model/entities";
import { useEntitiesOfTypeById } from "../../hooks/useEntities";

/** Order in which roles are listed (family first). */
const ROLE_RANK = new Map(ROLES.map((r, i) => [r, i]));

/** A character's relations with other characters (character entry). */
export function PersonRelations({ personId }: { personId: string }) {
  const t = useT();
  const locale = useLocale();
  const relations = useApp((s) => s.relations);
  const addRelation = useApp((s) => s.addRelation);
  const updateRelation = useApp((s) => s.updateRelation);
  const select = useApp((s) => s.select);
  const [newRole, setNewRole] = useState<Role>(Role.Parent);
  /** Relation just created as "Otra…" (Other…): its text field starts focused */
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const people = useEntitiesOfTypeById(EntityType.Character);
  const isPerson = (id: string) => people.has(id);
  const links = relations
    .filter((r) => (r.fromId === personId || r.toId === personId) && isPersonRelation(r, isPerson))
    .map((r) => ({ r, role: roleOf(r, personId), other: people.get(otherOf(r, personId))! }))
    .sort((a, b) => ROLE_RANK.get(a.role)! - ROLE_RANK.get(b.role)! || a.other.name.localeCompare(b.other.name, locale));
  const siblings = inferredSiblings(personId, relations.filter((r) => isPersonRelation(r, isPerson)));

  const roleOptions: SelectOption[] = ROLES.map((r) => ({ value: r, label: r === Role.Other ? `${t.people.roles.other}…` : t.people.roles[r] }));
  const addOptions: SelectOption[] = [...people.values()]
    .filter((p) => p.id !== personId)
    .sort((a, b) => (a.name || "￿").localeCompare(b.name || "￿", locale))
    .map((p) => ({ value: p.id, label: p.name || t.common.unnamed }));

  /** Changing the role may flip the direction (e.g. from "Padre" (Father) to "Hijo" (Son)). */
  const changeRole = (id: string, role: Role) => updateRelation(id, relationFor(role, personId, otherOf(relations.find((r) => r.id === id)!, personId)));
  const add = (otherId: string) => {
    const r = relationFor(newRole, personId, otherId);
    addRelation(r.fromId, r.toId, r.kind);
    if (newRole === Role.Other) setJustAdded(((rs) => rs[rs.length - 1]?.id ?? null)(useApp.getState().relations));
  };

  return (
    <div className="link-list">
      {links.length === 0 && siblings.length === 0 && <p className="link-empty">{t.people.empty}</p>}
      {links.map(({ r, role, other }) => (
        <div key={r.id} className="link-block">
          <div className="link-row">
            <div className="link-kind link-kind--lead link-kind--role">
              <RoleField
                value={role}
                options={roleOptions}
                otherValue={Role.Other}
                note={r.note}
                placeholder={t.people.otherReason}
                ariaLabel={t.people.pickRole}
                autoFocus={r.id === justAdded}
                onChange={(v) => changeRole(r.id, v as Role)}
                onNote={(note) => updateRelation(r.id, { note })}
              />
            </div>
            <Avatar name={other.name || "?"} size={22} />
            <LinkName to={{ kind: "entity", id: other.id }}>{other.name || t.common.unnamed}</LinkName>
            <RemoveLink relationId={r.id} label={t.people.remove} />
          </div>
        </div>
      ))}
      {addOptions.length > 0 && (
        <div className="link-add link-add--pair">
          <div className="link-kind link-kind--role">
            <Select size="sm" value={newRole} options={roleOptions} onChange={(v) => setNewRole(v as Role)} ariaLabel={t.people.pickRole} />
          </div>
          <AddPicker label={t.people.add} options={addOptions} onAdd={add} />
        </div>
      )}
      {siblings.length > 0 && (
        <div className="link-inherited">
          <h5>{t.people.inferred}</h5>
          {siblings.map((s) => {
            const p = people.get(s.id);
            if (!p) return null;
            return (
              <div key={s.id} className="link-row link-row--inherited">
                <Avatar name={p.name || "?"} size={22} />
                <LinkName to={{ kind: "entity", id: p.id }}>{p.name || t.common.unnamed}</LinkName>
                <span className="link-via"><CornerDownRight size={12} /> {t.people.via(people.get(s.via)?.name || t.common.unnamed)}</span>
              </div>
            );
          })}
        </div>
      )}
      {(links.length > 0 || siblings.length > 0) && (
        <div className="link-footer">
          <Button size="sm" variant="ghost" icon={<Network size={14} />} onClick={() => select({ kind: "relations", focus: personId })}>{t.people.viewAll}</Button>
        </div>
      )}
    </div>
  );
}
