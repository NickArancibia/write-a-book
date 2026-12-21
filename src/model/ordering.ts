import type { Entity } from "./types";
import { groupBy } from "../lib/collections";

/** "root" = at the end of the top level */
export type DropPosition = "before" | "after" | "inside" | "root";

/** Sibling order: manual order and, on ties (old/imported entities), by name. */
export const bySortThenName = (a: Entity, b: Entity) =>
  a.sort - b.sort || (a.name || "￿").localeCompare(b.name || "￿", undefined, { sensitivity: "base" });

/** Something that hangs from a parent (entries, documents). */
export interface TreeNode { id: string; parentId: string | null }

/**
 * Nodes of one tree in depth-first order, with their depth. A node whose parent isn't in the list is a root.
 * `skip` leaves out a node together with everything inside it.
 */
export function treeOrder<T extends TreeNode>(
  nodes: T[],
  compare: (a: T, b: T) => number,
  skip?: (node: T) => boolean,
): { node: T; depth: number }[] {
  const ids = new Set(nodes.map((n) => n.id));
  const childrenOf = groupBy(nodes, (n) => (n.parentId && ids.has(n.parentId) ? n.parentId : null));
  const out: { node: T; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const n of (childrenOf.get(parent) ?? []).sort(compare)) {
      if (seen.has(n.id) || skip?.(n)) continue;
      seen.add(n.id);
      out.push({ node: n, depth });
      walk(n.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** Sort value for an item added at the end of `items`. */
export const nextSort = (items: { sort: number }[]) => Math.max(0, ...items.map((x) => x.sort)) + 1;

/** `list` with `item` inserted right before or after the item with id `refId` (at the end if it isn't there). */
export function insertNear<T extends { id: string }>(list: T[], refId: string, item: T, position: "before" | "after"): T[] {
  const i = list.findIndex((x) => x.id === refId);
  const at = i < 0 ? list.length : i + (position === "after" ? 1 : 0);
  return [...list.slice(0, at), item, ...list.slice(at)];
}

/** Effective parent: if the parent doesn't exist (or is of another type) the entity hangs from the top level. */
function effectiveParent(e: Entity, sameTypeIds: Set<string>): string | null {
  return e.parentId && sameTypeIds.has(e.parentId) ? e.parentId : null;
}

/** Is `candidate` `id` or one of its descendants? */
export function isSelfOrDescendant(all: Entity[], id: string, candidate: string | null): boolean {
  const byId = new Map(all.map((e) => [e.id, e]));
  for (let p = candidate; p; p = byId.get(p)?.parentId ?? null) {
    if (p === id) return true;
  }
  return false;
}

/**
 * Computes how the tree ends up when moving `id` relative to `refId`.
 * Returns the entities that change (order and/or parent), or null if the move is invalid.
 */
export function planEntityMove(all: Entity[], id: string, refId: string | null, position: DropPosition): Entity[] | null {
  const moving = all.find((e) => e.id === id);
  if (!moving) return null;
  const ref = refId ? all.find((e) => e.id === refId) : undefined;
  if (position !== "root" && (!ref || ref.type !== moving.type || ref.id === id)) return null;

  const sameType = all.filter((e) => e.type === moving.type);
  const ids = new Set(sameType.map((e) => e.id));
  const newParent = position === "inside" ? ref!.id : position === "root" ? null : effectiveParent(ref!, ids);
  if (isSelfOrDescendant(sameType, id, newParent)) return null;

  const siblings = sameType.filter((e) => e.id !== id && effectiveParent(e, ids) === newParent).sort(bySortThenName);
  if (position === "inside" || position === "root") siblings.push(moving);
  else siblings.splice(siblings.findIndex((e) => e.id === ref!.id) + (position === "after" ? 1 : 0), 0, moving);

  const changed: Entity[] = [];
  siblings.forEach((e, i) => {
    const sort = i + 1;
    const parentId = e.id === id ? newParent : e.parentId;
    if (sort !== e.sort || parentId !== e.parentId) changed.push({ ...e, sort, parentId });
  });
  return changed;
}

/** The given ids plus everything inside them (any depth). */
export function withDescendants(all: TreeNode[], ids: string[]): string[] {
  const out = new Set<string>();
  const childrenOf = groupBy(all.filter((e) => e.parentId), (e) => e.parentId!);
  const add = (id: string) => {
    if (out.has(id)) return;
    out.add(id);
    (childrenOf.get(id) ?? []).forEach((c) => add(c.id));
  };
  ids.forEach(add);
  return [...out];
}

/* ---------- Sidebar folders ---------- */

/** A top-level item of a group (entity without parent, note or map). */
export interface RootItem { key: string; sort: number; folderId: string | null }

/**
 * Moves `moving` (in that order) to folder `folderId` (null = loose items), before or after `refKey`
 * or at the end if there's no reference. Returns the new order and folder of the items that change.
 * Items in each folder (and loose items) are numbered separately.
 */
export function planRelocate(
  items: RootItem[], moving: string[], folderId: string | null, refKey?: string, position: "before" | "after" = "after",
): Map<string, { sort: number; folderId: string | null }> {
  const set = new Set(moving);
  const byKey = new Map(items.map((i) => [i.key, i]));
  const container = items.filter((i) => (i.folderId ?? null) === folderId && !set.has(i.key)).sort((a, b) => a.sort - b.sort);
  const ref = refKey && !set.has(refKey) ? container.findIndex((i) => i.key === refKey) : -1;
  const at = ref === -1 ? container.length : ref + (position === "after" ? 1 : 0);
  const order = [...container.map((i) => i.key)];
  order.splice(at, 0, ...moving);
  const out = new Map<string, { sort: number; folderId: string | null }>();
  order.forEach((k, i) => {
    const cur = byKey.get(k);
    const sort = i + 1;
    if (!cur || cur.sort !== sort || (cur.folderId ?? null) !== folderId) out.set(k, { sort, folderId });
  });
  return out;
}
