import {
  Users, User, MapPin, Flag, CalendarClock, Gem, type LucideIcon,
} from "lucide-react";

/** Entry types. The value is what gets stored in the `entities.type` column. */
export const EntityType = {
  Character: "character",
  Group: "group",
  Place: "place",
  Faction: "faction",
  Event: "event",
  Item: "item",
} as const;
export type EntityType = (typeof EntityType)[keyof typeof EntityType];

/** Field keys of an entry (stored as keys of the `entities.fields` JSON). */
export const EntityField = {
  // character
  Role: "role", Age: "age", Appearance: "appearance", Personality: "personality", Motivation: "motivation",
  Backstory: "backstory", Arc: "arc",
  // shared
  Kind: "kind", Description: "description", History: "history",
  // group
  Dynamics: "dynamics",
  // place
  Government: "government", Geography: "geography", Society: "society", Icon: "icon",
  // faction
  Leader: "leader", Goal: "goal",
  // event
  Date: "date", Location: "location", Consequences: "consequences",
  // item
  Origin: "origin", Significance: "significance",
} as const;
export type FieldKey = (typeof EntityField)[keyof typeof EntityField];

/** Values of an entry's fields (rich text as editor JSON, short fields as plain text). */
export type EntityFields = Partial<Record<FieldKey, string>>;

/** Free notes of an entry: not a template field, but also a rich text (to-dos, formatting). */
export const NOTES_FIELD = "notes";

/** Fields edited with the rich text editor: the long template fields plus the free notes. */
export type RichFieldKey = FieldKey | typeof NOTES_FIELD;

/**
 * Structure of each entity type. Visible texts (names, labels,
 * placeholders) live in the i18n dictionaries, indexed by type and by field `key`.
 */
export interface FieldDef {
  key: FieldKey;
  /** "text" = single line, "long" = auto-growing paragraph */
  kind: "text" | "long";
}

export interface EntityTypeDef {
  icon: LucideIcon;
  /** Allows nesting entities of the same type (e.g. province inside nation) */
  nestable: boolean;
  fields: FieldDef[];
}

export const ENTITY_ORDER: EntityType[] = [
  EntityType.Character, EntityType.Group, EntityType.Place, EntityType.Faction, EntityType.Event, EntityType.Item,
];

const text = (key: FieldKey): FieldDef => ({ key, kind: "text" });
const long = (key: FieldKey): FieldDef => ({ key, kind: "long" });

/** Fields with a text editor (paragraphs + free notes): support formatting and to-dos. */
export function richFieldKeys(type: EntityType): RichFieldKey[] {
  return [...ENTITY_TYPES[type].fields.filter((f) => f.kind === "long").map((f) => f.key), NOTES_FIELD];
}

export const ENTITY_TYPES: Record<EntityType, EntityTypeDef> = {
  [EntityType.Character]: {
    icon: User,
    nestable: false,
    fields: [text(EntityField.Role), text(EntityField.Age), long(EntityField.Appearance), long(EntityField.Personality), long(EntityField.Motivation), long(EntityField.Backstory), long(EntityField.Arc)],
  },
  [EntityType.Group]: {
    icon: Users,
    nestable: false,
    fields: [text(EntityField.Kind), long(EntityField.Description), long(EntityField.Dynamics)],
  },
  [EntityType.Place]: {
    icon: MapPin,
    nestable: true,
    fields: [text(EntityField.Kind), text(EntityField.Government), long(EntityField.Description), long(EntityField.Geography), long(EntityField.Society), long(EntityField.History)],
  },
  [EntityType.Faction]: {
    icon: Flag,
    nestable: true,
    fields: [text(EntityField.Kind), text(EntityField.Leader), long(EntityField.Goal), long(EntityField.Description), long(EntityField.History)],
  },
  [EntityType.Event]: {
    icon: CalendarClock,
    nestable: false,
    fields: [text(EntityField.Date), text(EntityField.Location), long(EntityField.Description), long(EntityField.Consequences)],
  },
  [EntityType.Item]: {
    icon: Gem,
    nestable: false,
    fields: [long(EntityField.Description), long(EntityField.Origin), long(EntityField.Significance)],
  },
};
