import { Delaunay } from "d3-delaunay";
import { intersection, union, type MultiPolygon } from "polygon-clipping";
import polylabel from "polylabel";

/** Point in map coordinates */
export type Pt = [number, number];
/** Polygon as an open ring (the last point does NOT repeat the first) */
export type Poly = Pt[];

export interface RegionGeometry {
  id: string;
  points: Poly;
  /** Label position chosen by hand (otherwise it is computed) */
  labelAt?: Pt;
}

const EPS = 0.5;
const same = (a: Pt, b: Pt, eps = EPS) => Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;

/* ---------- Measurements ---------- */

function signedArea(p: Poly): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

export const area = (p: Poly) => Math.abs(signedArea(p));

/** Area centroid (falls outside very concave polygons: use labelPoint for labels). */
function centroid(p: Poly): Pt {
  const a = signedArea(p);
  if (Math.abs(a) < 1e-9) {
    const n = p.length || 1;
    return [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    const f = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * f;
    cy += (y1 + y2) * f;
  }
  return [cx / (6 * a), cy / (6 * a)];
}

/**
 * Best point for the label: the one deepest "inside" the polygon.
 * `holes`: zones to avoid (e.g. forests and lakes inside a province).
 */
export function labelPoint(p: Poly, holes: Poly[] = []): Pt {
  if (p.length < 3) return centroid(p);
  const r = polylabel([p, ...holes.filter((h) => h.length >= 3)], 1);
  if (holes.length && !Number.isFinite(r[0])) return labelPoint(p);
  return [r[0], r[1]];
}

export function bbox(p: Poly) {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export function pointInPolygon([x, y]: Pt, p: Poly): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function closestPointOnSegment(p: Pt, a: Pt, b: Pt): { point: Pt; t: number; dist: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  const point: Pt = [a[0] + t * dx, a[1] + t * dy];
  return { point, t, dist: Math.hypot(p[0] - point[0], p[1] - point[1]) };
}

/* ---------- Split a territory into N parts ---------- */

/** Seeded pseudo-random generator (same seed → same split). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const closeRing = (p: Poly): Pt[] => [...p, p[0]];
const openRing = (r: Pt[]): Poly => (r.length > 1 && same(r[0], r[r.length - 1], 1e-9) ? r.slice(0, -1) : r);

function largestPiece(mp: MultiPolygon): { main: Poly | null; rest: Poly[] } {
  const pieces = mp.map((poly) => openRing(poly[0] as Pt[])).filter((p) => p.length >= 3);
  pieces.sort((a, b) => area(b) - area(a));
  return { main: pieces[0] ?? null, rest: pieces.slice(1) };
}

/**
 * Splits a polygon into `n` regions of similar size (Voronoi + Lloyd relaxation),
 * clipped exactly to the outline. Borders between regions share vertices.
 */
export function splitPolygon(poly: Poly, n: number, seed = 1, relax = 5): Poly[] {
  if (n <= 1 || poly.length < 3) return [poly];
  const rand = rng(seed);
  const { minX, minY, maxX, maxY } = bbox(poly);
  const subject = [closeRing(poly)];

  // Random seeds inside the polygon
  let seeds: Pt[] = [];
  for (let tries = 0; seeds.length < n && tries < n * 500; tries++) {
    const p: Pt = [minX + rand() * (maxX - minX), minY + rand() * (maxY - minY)];
    if (pointInPolygon(p, poly)) seeds.push(p);
  }
  if (seeds.length < 2) return [poly];

  const cellsFor = (pts: Pt[]) => {
    const vor = Delaunay.from(pts).voronoi([minX - 1, minY - 1, maxX + 1, maxY + 1]);
    return pts.map((_, i) => {
      const cell = vor.cellPolygon(i) as Pt[] | null;
      return cell ? intersection(subject, [cell]) : [];
    });
  };

  for (let k = 0; k < relax; k++) {
    seeds = cellsFor(seeds).map((mp, i) => {
      const { main } = largestPiece(mp);
      return main ? centroid(main) : seeds[i];
    });
  }

  // Final cells; if a cell ended up split (concave outline), the loose pieces
  // are merged into a neighbor so no gaps are left.
  const raw = cellsFor(seeds).map(largestPiece);
  const cells: (Poly | null)[] = raw.map((r) => r.main);
  raw.forEach((r) => {
    for (const piece of r.rest) {
      for (let j = 0; j < cells.length; j++) {
        const c = cells[j];
        if (!c) continue;
        const merged = union([closeRing(c)], [closeRing(piece)]);
        if (merged.length === 1) {
          cells[j] = openRing(merged[0][0] as Pt[]);
          break;
        }
      }
    }
  });
  return snapVertices(cells.filter((c): c is Poly => !!c && c.length >= 3), 0.01);
}

/** Unifies nearly equal vertices across polygons (so shared borders match). */
function snapVertices(polys: Poly[], eps = EPS): Poly[] {
  const canon: Pt[] = [];
  const snap = (p: Pt): Pt => {
    for (const c of canon) if (same(c, p, eps)) return c;
    const c: Pt = [p[0], p[1]];
    canon.push(c);
    return c;
  };
  return polys.map((poly) => {
    const out: Poly = [];
    for (const p of poly.map(snap)) if (!out.length || !same(out[out.length - 1], p, 1e-9)) out.push([p[0], p[1]]);
    if (out.length > 1 && same(out[0], out[out.length - 1], 1e-9)) out.pop();
    return out;
  });
}

/* ---------- Editing with shared borders ---------- */

/** Moves a vertex and every vertex matching it in other regions. */
export function moveSharedVertex<T extends RegionGeometry>(regions: T[], from: Pt, to: Pt, eps = EPS): T[] {
  return regions.map((r) =>
    r.points.some((p) => same(p, from, eps))
      ? { ...r, points: r.points.map((p) => (same(p, from, eps) ? ([to[0], to[1]] as Pt) : p)) }
      : r,
  );
}

/** Adds a vertex on edge a–b, in every region sharing that edge. */
export function insertSharedVertex<T extends RegionGeometry>(regions: T[], a: Pt, b: Pt, at: Pt, eps = EPS): T[] {
  return regions.map((r) => {
    const pts = r.points;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      if ((same(p, a, eps) && same(q, b, eps)) || (same(p, b, eps) && same(q, a, eps))) {
        const next = [...pts];
        next.splice(i + 1, 0, [at[0], at[1]]);
        return { ...r, points: next };
      }
    }
    return r;
  });
}

/** Removes a vertex from every region that has it (if they keep at least 3). */
export function removeSharedVertex<T extends RegionGeometry>(regions: T[], v: Pt, eps = EPS): T[] {
  return regions.map((r) => {
    if (!r.points.some((p) => same(p, v, eps))) return r;
    const next = r.points.filter((p) => !same(p, v, eps));
    return next.length >= 3 ? { ...r, points: next } : r;
  });
}

/** Nearest existing vertex (for "snapping" while drawing). */
export function nearestVertex(regions: RegionGeometry[], p: Pt, maxDist: number): Pt | null {
  let best: Pt | null = null;
  let bestD = maxDist;
  for (const r of regions) {
    for (const q of r.points) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d <= bestD) { bestD = d; best = q; }
    }
  }
  return best;
}

/* ---------- Neighbor colors ---------- */

/** Neighboring regions: they share at least one edge (two consecutive vertices). */
export function neighbors(regions: RegionGeometry[], eps = EPS): Map<string, Set<string>> {
  const key = (p: Pt) => `${Math.round(p[0] / eps)}:${Math.round(p[1] / eps)}`;
  const edgeOwners = new Map<string, string[]>();
  for (const r of regions) {
    for (let i = 0; i < r.points.length; i++) {
      const a = key(r.points[i]);
      const b = key(r.points[(i + 1) % r.points.length]);
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      edgeOwners.set(k, [...(edgeOwners.get(k) ?? []), r.id]);
    }
  }
  const out = new Map<string, Set<string>>(regions.map((r) => [r.id, new Set()]));
  for (const owners of edgeOwners.values()) {
    for (const a of owners) for (const b of owners) if (a !== b) out.get(a)!.add(b);
  }
  return out;
}

/** Assigns palette colors so that no two neighbors repeat (if the palette is large enough). */
export function assignColors(ids: string[], adj: Map<string, Set<string>>, palette: string[], offset = 0): Map<string, string> {
  const out = new Map<string, string>();
  const order = [...ids].sort((a, b) => (adj.get(b)?.size ?? 0) - (adj.get(a)?.size ?? 0));
  for (const id of order) {
    const used = new Set([...(adj.get(id) ?? [])].map((n) => out.get(n)).filter(Boolean));
    let color = palette[(offset + out.size) % palette.length];
    for (let i = 0; i < palette.length; i++) {
      const c = palette[(offset + i) % palette.length];
      if (!used.has(c)) { color = c; break; }
    }
    out.set(id, color);
  }
  return out;
}

/* ---------- Natural borders ---------- */

function hashSeed(...nums: number[]): number {
  let h = 2166136261;
  for (const n of nums) {
    const v = Math.round(n * 100);
    h ^= v & 0xffff; h = Math.imul(h, 16777619);
    h ^= v >>> 16; h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const lexLess = (a: Pt, b: Pt) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/**
 * Intermediate points so that edge a→b looks natural (fractal midpoint displacement).
 * It is canonical: edge b→a yields exactly the same points in reverse order, so two neighboring
 * regions generate the same border. Returns the points between a and b (excluding them).
 */
export function jaggedEdge(a: Pt, b: Pt, roughness: number, seed: number, minSeg = 9): Pt[] {
  if (roughness <= 0) return [];
  const forward = lexLess(a, b);
  const [p, q] = forward ? [a, b] : [b, a];
  const rand = rng(hashSeed(p[0], p[1], q[0], q[1], seed));
  const amp = 0.18 * roughness;
  const rec = (u: Pt, v: Pt, depth: number): Pt[] => {
    const dx = v[0] - u[0];
    const dy = v[1] - u[1];
    const len = Math.hypot(dx, dy);
    if (depth === 0 || len < minSeg) return [];
    const off = (rand() * 2 - 1) * amp * len;
    const mid: Pt = [(u[0] + v[0]) / 2 - (dy / len) * off, (u[1] + v[1]) / 2 + (dx / len) * off];
    return [...rec(u, mid, depth - 1), mid, ...rec(mid, v, depth - 1)];
  };
  const pts = rec(p, q, 6).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as Pt);
  return forward ? pts : pts.reverse();
}

function distToPolyline(p: Pt, ring: Poly): number {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) d = Math.min(d, closestPointOnSegment(p, ring[i], ring[(i + 1) % ring.length]).dist);
  return d;
}

/** Makes every edge of a polygon irregular (e.g. a coastline). */
function roughenPolygon(poly: Poly, roughness: number, seed: number): Poly {
  if (roughness <= 0) return poly;
  const out: Poly = [];
  poly.forEach((a, i) => {
    out.push(a);
    out.push(...jaggedEdge(a, poly[(i + 1) % poly.length], roughness, seed));
  });
  return out;
}

/**
 * Natural borders between the parts of a split: only inner borders are altered
 * (those on the outline stay as they were) and the result is clipped to the outline.
 */
function roughenCells(cells: Poly[], outline: Poly, roughness: number, seed: number): Poly[] {
  if (roughness <= 0) return cells;
  const onOutline = (a: Pt, b: Pt) => {
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return distToPolyline(a, outline) < 0.5 && distToPolyline(b, outline) < 0.5 && distToPolyline(mid, outline) < 0.5;
  };
  const rough = cells.map((cell) => {
    const out: Poly = [];
    cell.forEach((a, i) => {
      const b = cell[(i + 1) % cell.length];
      out.push(a);
      if (!onOutline(a, b)) out.push(...jaggedEdge(a, b, roughness, seed));
    });
    return out;
  });
  const subject = [closeRing(outline)];
  const clipped = rough.map((c) => largestPiece(intersection(subject, [closeRing(c)])).main ?? c);
  return snapVertices(clipped, 0.01);
}

export interface SplitOptions {
  /** 0 = straight, 1 = very irregular */
  roughness?: number;
  /** true = similar sizes (more relaxation); false = more varied */
  even?: boolean;
}

/** Full split with "realism" options. */
export function splitNatural(poly: Poly, n: number, seed: number, opts: SplitOptions = {}): Poly[] {
  const cells = splitPolygon(poly, n, seed, opts.even === false ? 1 : 5);
  return roughenCells(cells, poly, opts.roughness ?? 0, seed);
}

/* ---------- Generate a territory ---------- */

/**
 * Organic outline of a landmass: star-shaped (no self-crossings) with random harmonics
 * and an irregular coastline. Fills a good part of the w×h canvas.
 */
export function generateLandmass(
  w: number, h: number, seed: number, roughness = 0.6,
  place: { cx: number; cy: number; rx: number; ry: number } = { cx: w / 2, cy: h / 2, rx: w * 0.38, ry: h * 0.38 },
): Poly {
  const rand = rng(seed * 7919 + 13);
  const harmonics = [2, 3, 4, 5, 6, 7].map((k) => ({ k, amp: ((0.25 + rand() * 0.5) / k) * 0.9, phase: rand() * Math.PI * 2 }));
  const K = 48;
  const { cx, cy, rx, ry } = place;
  const base: Poly = [];
  for (let i = 0; i < K; i++) {
    const th = (i / K) * Math.PI * 2;
    let r = 1;
    for (const hm of harmonics) r += hm.amp * Math.sin(hm.k * th + hm.phase);
    r = Math.max(0.45, Math.min(1.25, r));
    base.push([cx + rx * r * Math.cos(th), cy + ry * r * Math.sin(th)]);
  }
  const coast = roughenPolygon(base, roughness, seed);
  return coast.map(([x, y]) => [Math.max(12, Math.min(w - 12, x)), Math.max(12, Math.min(h - 12, y))] as Pt);
}

/* ---------- Freehand stroke ---------- */

/** Simplifies a stroke (Ramer–Douglas–Peucker) by removing points that add no shape. */
export function simplify(points: Pt[], tolerance: number): Pt[] {
  if (points.length <= 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = closestPointOnSegment(points[i], points[s], points[e]).dist;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (idx !== -1 && maxD > tolerance) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/* ---------- Transformations (move, scale, rotate) ---------- */

/** Affine matrix [a, b, c, d, e, f]: x' = a·x + c·y + e ; y' = b·x + d·y + f */
export type Affine = [number, number, number, number, number, number];

export const translate = (dx: number, dy: number): Affine => [1, 0, 0, 1, dx, dy];

/** Scale relative to a fixed point (the anchor). */
export const scaleAround = (sx: number, sy: number, [ax, ay]: Pt): Affine => [sx, 0, 0, sy, ax - sx * ax, ay - sy * ay];

/** Rotate `angle` radians around a center. */
export function rotateAround(angle: number, [cx, cy]: Pt): Affine {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy];
}

const r2 = (n: number) => Math.round(n * 100) / 100 || 0; // "|| 0" avoids -0

export function applyAffine(pts: Poly, [a, b, c, d, e, f]: Affine): Poly {
  return pts.map(([x, y]) => [r2(a * x + c * y + e), r2(b * x + d * y + f)] as Pt);
}

/** Applies the transformation only to the given regions. */
export function transformRegions<T extends RegionGeometry>(regions: T[], ids: Set<string>, m: Affine): T[] {
  return regions.map((r) => {
    if (!ids.has(r.id)) return r;
    const out = { ...r, points: applyAffine(r.points, m) };
    if (r.labelAt) out.labelAt = applyAffine([r.labelAt], m)[0]; // the label follows the shape
    return out;
  });
}

/** Rectangle containing all the polygons. */
export function bboxAll(polys: Poly[]) {
  const all = polys.flat();
  if (!all.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return bbox(all);
}

/**
 * Free spot for a new landmass with radii rx×ry: the center farthest away
 * from what is already drawn, without leaving the canvas.
 */
export function emptySpot(w: number, h: number, existing: Poly[], rx: number, ry: number): { center: Pt; free: boolean } {
  if (!existing.length) return { center: [w / 2, h / 2], free: true };
  const boxes = existing.map(bbox);
  const margin = 16;
  let best: Pt = [w / 2, h / 2];
  let bestScore = -Infinity;
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const cx = rx + margin + ((w - 2 * (rx + margin)) * i) / steps;
      const cy = ry + margin + ((h - 2 * (ry + margin)) * j) / steps;
      if (cx - rx < 0 || cy - ry < 0 || cx + rx > w || cy + ry > h) continue;
      // Distance (normalized by size) from the candidate oval to the nearest box
      let score = Infinity;
      for (const b of boxes) {
        const dx = Math.max(b.minX - (cx + rx), cx - rx - b.maxX, 0);
        const dy = Math.max(b.minY - (cy + ry), cy - ry - b.maxY, 0);
        const overlapX = Math.min(cx + rx, b.maxX) - Math.max(cx - rx, b.minX);
        const overlapY = Math.min(cy + ry, b.maxY) - Math.max(cy - ry, b.minY);
        const s = dx > 0 || dy > 0 ? Math.hypot(dx, dy) : -Math.max(0, overlapX) * Math.max(0, overlapY) / (rx * ry);
        score = Math.min(score, s);
      }
      if (score > bestScore) { bestScore = score; best = [cx, cy]; }
    }
  }
  return { center: best, free: bestScore > 0 };
}

/**
 * Places a new landmass: in a free spot on the canvas or, if it doesn't fit,
 * by growing the canvas to the right. Returns the center and the required width.
 */
export function placeLandmass(w: number, h: number, existing: Poly[], rx: number, ry: number): { center: Pt; width: number } {
  const spot = emptySpot(w, h, existing, rx, ry);
  if (spot.free) return { center: spot.center, width: w };
  const right = Math.max(w, ...existing.map((p) => bbox(p).maxX));
  const width = Math.ceil(right + 2 * rx + 80);
  return { center: [right + rx + 40, Math.min(Math.max(h / 2, ry + 16), h - ry - 16)], width };
}

/** Outline of several regions together (every ring of the union: pieces and holes). */
export function unionRings(polys: Poly[]): Poly[] {
  const valid = polys.filter((p) => p.length >= 3);
  if (!valid.length) return [];
  const [first, ...rest] = valid.map((p) => [closeRing(p)]);
  return union(first, ...rest).flatMap((poly) => poly.map((ring) => openRing(ring as Pt[])));
}

/** SVG path for several rings. */
export const ringsToPath = (rings: Poly[]) =>
  rings.map((r) => `M${r.map((q) => `${q[0]},${q[1]}`).join("L")}Z`).join(" ");

/* ---------- Lines (rivers, roads) and anchors ---------- */

/** Smooth curve through every point (Catmull-Rom → Bézier). */
export function smoothPath(pts: Pt[]): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) return `M${pts[0][0]},${pts[0][1]}L${pts[1][0]},${pts[1][1]}`;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** Point representing a region: an area's center, the point itself, or a line's midpoint. */
export function anchorOf(shape: "area" | "point" | "line" | "text", points: Pt[]): Pt {
  if (!points.length) return [0, 0];
  if (shape === "point" || shape === "text") return points[0];
  if (shape === "line") {
    // point halfway along the path
    const lens = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    let half = lens.reduce((a, b) => a + b, 0) / 2;
    for (let i = 0; i < lens.length; i++) {
      if (half <= lens[i]) {
        const t = lens[i] ? half / lens[i] : 0;
        return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t];
      }
      half -= lens[i];
    }
    return points[points.length - 1];
  }
  return labelPoint(points);
}
