import type { Relation } from "./types";

/**
 * Every relation kind stored in the `relations` table (one table for all of them).
 * Which entries each kind connects is noted next to it; `Other` uses the relation's `note` as free text.
 */
export const RelationKind = {
  // character → character (see kinship.ts: directed kinds go from the parent / mentor / liege)
  Parent: "parent",
  Partner: "partner",
  Sibling: "sibling",
  Mentor: "mentor",
  Liege: "liege",
  Friend: "friend",
  Ally: "ally",
  Rival: "rival",
  Enemy: "enemy",
  // character → place
  LivesIn: "lives_in",
  Rules: "rules",
  BornIn: "born_in",
  Visits: "visits",
  // character → character or character → place, with a free-text reason
  Other: "other",
  // event → any entry that takes part in it
  Participant: "participant",
  // event → chapter where it appears
  AppearsIn: "appears_in",
  // place → additional territory it belongs to (the first one is its parentId)
  AlsoIn: "also_in",
} as const;
export type RelationKind = (typeof RelationKind)[keyof typeof RelationKind];

/** Character → place kinds, in the order the picker shows them. */
export const PLACE_LINK_KINDS = [
  RelationKind.LivesIn, RelationKind.Rules, RelationKind.BornIn, RelationKind.Visits, RelationKind.Other,
] as const;
export type PlaceLinkKind = (typeof PLACE_LINK_KINDS)[number];
export const isPlaceLinkKind = (k: string): k is PlaceLinkKind => (PLACE_LINK_KINDS as readonly string[]).includes(k);

/** Character → place links that point at any of `placeIds` (from a character, per `isCharacter`). */
export function placeLinksTo(relations: Relation[], placeIds: ReadonlySet<string>, isCharacter: (id: string) => boolean): Relation[] {
  return relations.filter((r) => placeIds.has(r.toId) && isPlaceLinkKind(r.kind) && isCharacter(r.fromId));
}
