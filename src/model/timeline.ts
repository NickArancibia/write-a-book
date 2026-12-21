import type { Entity, Relation } from "./types";
import { RelationKind } from "./relations";

/**
 * Timeline: the user decides the chronological order of events (dates are free text,
 * "Invierno del 340", "Hace siglos": they can't be sorted automatically). Eras are titled separators
 * within that same list: an event belongs to the last era above it.
 *
 * Stored as a single value in `meta` ("timeline"). Events are entities of type "event"; those
 * not yet in the list (just created from the sidebar) are appended at the end.
 */
export type TimelineItem =
  | { kind: "event"; id: string }
  | { kind: "era"; id: string; name: string; collapsed?: boolean };

export interface Timeline {
  items: TimelineItem[];
}

export const EMPTY_TIMELINE: Timeline = { items: [] };

export const itemKey = (it: TimelineItem) => `${it.kind}:${it.id}`;

export function parseTimeline(raw: string | null | undefined): Timeline {
  if (!raw) return EMPTY_TIMELINE;
  try {
    const v = JSON.parse(raw) as { items?: unknown };
    if (!Array.isArray(v.items)) return EMPTY_TIMELINE;
    const items: TimelineItem[] = [];
    for (const it of v.items as Record<string, unknown>[]) {
      if (!it || typeof it.id !== "string") continue;
      if (it.kind === "event") items.push({ kind: "event", id: it.id });
      else if (it.kind === "era") items.push({ kind: "era", id: it.id, name: typeof it.name === "string" ? it.name : "", collapsed: it.collapsed === true || undefined });
    }
    return { items };
  } catch {
    return EMPTY_TIMELINE;
  }
}

/** Drops events that no longer exist (or duplicates) and appends the missing ones at the end. */
export function normalizeTimeline(tl: Timeline, events: Pick<Entity, "id" | "sort" | "createdAt">[]): TimelineItem[] {
  const exists = new Set(events.map((e) => e.id));
  const seen = new Set<string>();
  const out: TimelineItem[] = [];
  for (const it of tl.items) {
    const k = itemKey(it);
    if (seen.has(k) || (it.kind === "event" && !exists.has(it.id))) continue;
    seen.add(k);
    out.push(it);
  }
  const missing = events
    .filter((e) => !seen.has(`event:${e.id}`))
    .sort((a, b) => a.sort - b.sort || a.createdAt.localeCompare(b.createdAt));
  for (const e of missing) out.push({ kind: "event", id: e.id });
  return out;
}

/** How far the block that moves with item `i` reaches: an era drags its events along. */
function blockEnd(items: TimelineItem[], i: number): number {
  if (items[i]?.kind !== "era") return i + 1;
  let j = i + 1;
  while (j < items.length && items[j].kind !== "era") j++;
  return j;
}

/**
 * Moves an item before or after another. An era moves with all its events; dropping it
 * inside its own block changes nothing.
 */
export function moveItem(items: TimelineItem[], activeKey: string, overKey: string, position: "before" | "after"): TimelineItem[] {
  const from = items.findIndex((it) => itemKey(it) === activeKey);
  if (from < 0 || activeKey === overKey) return items;
  const end = blockEnd(items, from);
  const block = items.slice(from, end);
  if (block.some((it) => itemKey(it) === overKey)) return items;
  const rest = [...items.slice(0, from), ...items.slice(end)];
  const over = rest.findIndex((it) => itemKey(it) === overKey);
  if (over < 0) return items;
  let at = position === "before" ? over : over + 1;
  // "After" an era: another era goes after all its events (otherwise it would take them), and an
  // event dropped on a collapsed era goes to the end of that era
  const target = rest[over];
  if (position === "after" && target.kind === "era" && (block[0].kind === "era" || target.collapsed)) at = blockEnd(rest, over);
  return [...rest.slice(0, at), ...block, ...rest.slice(at)];
}

/** Appends an event at the end of an era (or of the whole timeline if no era is given). */
export function insertEvent(items: TimelineItem[], eventId: string, eraId?: string | null): TimelineItem[] {
  const item: TimelineItem = { kind: "event", id: eventId };
  const clean = items.filter((it) => !(it.kind === "event" && it.id === eventId));
  if (!eraId) return [...clean, item];
  const i = clean.findIndex((it) => it.kind === "era" && it.id === eraId);
  if (i < 0) return [...clean, item];
  const end = blockEnd(clean, i);
  return [...clean.slice(0, end), item, ...clean.slice(end)];
}

/** The era of each event (the last one above it in the list) */
export function eraOfEvents(items: TimelineItem[]): Map<string, Extract<TimelineItem, { kind: "era" }>> {
  const out = new Map<string, Extract<TimelineItem, { kind: "era" }>>();
  let era: Extract<TimelineItem, { kind: "era" }> | null = null;
  for (const it of items) {
    if (it.kind === "era") era = it;
    else if (era) out.set(it.id, era);
  }
  return out;
}

/** Ids of an event's participants, in the order they were added */
export const participantsOf = (eventId: string, relations: Relation[]) =>
  relations.filter((r) => r.fromId === eventId && r.kind === RelationKind.Participant);

/** Chapters where an event appears */
export const chaptersOf = (eventId: string, relations: Relation[]) =>
  relations.filter((r) => r.fromId === eventId && r.kind === RelationKind.AppearsIn);

/** Ids of the events an entry takes part in */
export function eventsWith(entityId: string, relations: Relation[]): Set<string> {
  return new Set(relations.filter((r) => r.toId === entityId && r.kind === RelationKind.Participant).map((r) => r.fromId));
}
