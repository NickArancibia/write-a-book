import type { DocMeta, Entity, MapMeta, Region, Relation } from "./types";
import { EntityType } from "./entities";
import { placeLinksTo } from "./relations";
import { plainText } from "../lib/richText";

/* ---------- Recent changes ---------- */

export type RecentItem =
  | { kind: "entity"; id: string; type: EntityType; title: string; updatedAt: string }
  | { kind: "doc"; id: string; docKind: DocMeta["kind"]; title: string; updatedAt: string }
  | { kind: "map"; id: string; title: string; updatedAt: string };

export function recentItems(entities: Entity[], docs: DocMeta[], maps: MapMeta[], limit = 6): RecentItem[] {
  const all: RecentItem[] = [
    ...entities.map((e) => ({ kind: "entity" as const, id: e.id, type: e.type, title: e.name, updatedAt: e.updatedAt })),
    ...docs.map((d) => ({ kind: "doc" as const, id: d.id, docKind: d.kind, title: d.title, updatedAt: d.updatedAt })),
    ...maps.map((m) => ({ kind: "map" as const, id: m.id, title: m.name, updatedAt: m.updatedAt })),
  ];
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
}

/* ---------- To complete ---------- */

export type GapKind = "unnamed" | "placeholderName" | "noMotivation" | "personNoPlace" | "placeNotOnMap";

export interface Gap {
  kind: GapKind;
  entities: Entity[];
}

/**
 * Suggestions of things to complete. Only those that apply to the project show up
 * (e.g. "places off the map" only if there is already a map).
 */
export function findGaps(entities: Entity[], relations: Relation[], regions: Region[], maps: MapMeta[]): Gap[] {
  const gaps: Gap[] = [];
  const add = (kind: GapKind, list: Entity[]) => { if (list.length) gaps.push({ kind, entities: list }); };

  add("unnamed", entities.filter((e) => !e.name.trim()));

  // Placeholder name: "Provincia 3" when the type is "Provincia" (what "Dividir" (Split) creates)
  add("placeholderName", entities.filter((e) => {
    const kindLabel = (e.fields.kind ?? "").trim();
    return e.type === EntityType.Place && !!kindLabel && new RegExp(`^${kindLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+\\d+$`, "i").test(e.name.trim());
  }));

  const people = entities.filter((e) => e.type === EntityType.Character && e.name.trim());
  add("noMotivation", people.filter((p) => !plainText(p.fields.motivation)));

  const places = entities.filter((e) => e.type === EntityType.Place);
  if (places.length) {
    const placeIds = new Set(places.map((p) => p.id));
    const linked = new Set(placeLinksTo(relations, placeIds, () => true).map((r) => r.fromId));
    add("personNoPlace", people.filter((p) => !linked.has(p.id)));
  }

  if (maps.length) {
    const drawn = new Set(regions.map((r) => r.entityId));
    add("placeNotOnMap", places.filter((p) => p.name.trim() && !drawn.has(p.id)));
  }
  return gaps;
}

/** "hace 5 minutos", "ayer"… */
export function relativeTime(iso: string, locale: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 45) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), "month");
  return rtf.format(Math.round(diff / (86400 * 365)), "year");
}
