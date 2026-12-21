import { RegionShape, type Entity, type Region } from "../model/types";
import { area, closestPointOnSegment, pointInPolygon, type Pt } from "./geometry";

/** Points along a line, every `step` units (vertices included). */
function sampleLine(points: Pt[], step = 8): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  if (points.length) out.push(points[points.length - 1]);
  return out;
}

/** The smallest area containing the point (the "deepest" one). */
function deepestArea(pt: Pt, areas: Region[]): Region | undefined {
  return areas.filter((r) => r.shape === RegionShape.Area && pointInPolygon(pt, r.points)).sort((a, b) => area(a.points) - area(b.points))[0];
}

/** Chain of places from one up to the root: [place, parent, grandparent…] */
function ancestry(entityId: string, entities: Map<string, Entity>): string[] {
  const out: string[] = [];
  for (let id: string | null = entityId; id && !out.includes(id); id = entities.get(id)?.parentId ?? null) out.push(id);
  return out;
}

/**
 * Which place something new falls inside:
 * - a point or an area: the smallest area that contains it;
 * - a line (river, road): the smallest place that contains it ENTIRELY (the common ancestor of
 *   everything it crosses). If it leaves every territory, none.
 */
export function suggestParent(points: Pt[], shape: "area" | "point" | "line", anchor: Pt, areas: Region[], entities: Entity[]): string | null {
  if (shape !== "line") return deepestArea(anchor, areas)?.entityId ?? null;
  const byId = new Map(entities.map((e) => [e.id, e]));
  let common: string[] | null = null;
  for (const pt of sampleLine(points)) {
    const leaf = deepestArea(pt, areas);
    if (!leaf) return null; // part of it is outside every territory
    const chain = ancestry(leaf.entityId, byId);
    common = common ? common.filter((id) => chain.includes(id)) : chain;
    if (!common.length) return null;
  }
  return common?.[0] ?? null;
}

/** Areas (excluding containers) a line crosses, in the order it traverses them. */
export function areasAlongLine(points: Pt[], areas: Region[], containers: Set<string>): Region[] {
  const leaves = areas.filter((r) => r.shape === RegionShape.Area && !containers.has(r.id));
  const seen: Region[] = [];
  for (const pt of sampleLine(points)) {
    const hit = leaves.filter((r) => pointInPolygon(pt, r.points)).sort((a, b) => area(a.points) - area(b.points))[0];
    if (hit && !seen.includes(hit)) seen.push(hit);
  }
  return seen;
}

/** Distance from a point to a polygon's edge (0 if it is inside). */
function distanceToArea(pt: Pt, poly: Pt[]): number {
  if (pointInPolygon(pt, poly)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) best = Math.min(best, closestPointOnSegment(pt, poly[i], poly[(i + 1) % poly.length]).dist);
  return best;
}

/**
 * Territories something placed on a border (a bridge) belongs to: the one containing it and those
 * within `radius`. Never a territory together with one containing it: the smaller one is kept.
 */
export function areasNear(pt: Pt, areas: Region[], entities: Entity[], radius: number): string[] {
  const byId = new Map(entities.map((e) => [e.id, e]));
  // First the ones containing it (smallest to largest), then the neighbors by proximity
  const near = areas
    .filter((r) => r.shape === RegionShape.Area && r.points.length >= 3)
    .map((r) => ({ r, d: distanceToArea(pt, r.points) }))
    .filter((x) => x.d <= radius)
    .sort((a, b) => a.d - b.d || area(a.r.points) - area(b.r.points));
  const out: string[] = [];
  for (const { r } of near) {
    if (out.includes(r.entityId)) continue;
    // One that contains or is contained in an already chosen one is redundant (the nation of two neighboring provinces)
    const chain = ancestry(r.entityId, byId);
    if (out.some((id) => ancestry(id, byId).includes(r.entityId) || chain.includes(id))) continue;
    out.push(r.entityId);
  }
  return out;
}
