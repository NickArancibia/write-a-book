import { RelationKind } from "./relations";
import type { Relation } from "./types";

/**
 * Relations between characters. In the database they're stored as a directed "structural" kind
 * (progenitor: from is the father/mother of to), and in the UI they're shown as the ROLE the
 * other person plays from the entity being viewed ("Padre/Madre", "Hijo/a", …).
 */
const PERSON_KINDS = [
  RelationKind.Parent, RelationKind.Partner, RelationKind.Sibling, RelationKind.Mentor, RelationKind.Liege,
  RelationKind.Friend, RelationKind.Ally, RelationKind.Rival, RelationKind.Enemy, RelationKind.Other,
] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];

/** Role of the other person, seen from the current entry (never stored: derived from kind + direction). */
export const Role = {
  Parent: "parent", Child: "child", Partner: "partner", Sibling: "sibling", Mentor: "mentor", Apprentice: "apprentice",
  Liege: "liege", Vassal: "vassal", Friend: "friend", Ally: "ally", Rival: "rival", Enemy: "enemy", Other: "other",
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const ROLES = Object.values(Role);

/** For each role: which kind is stored and whether the other person goes as the origin (from) of the relation. */
const ROLE_DEF: Record<Role, { kind: PersonKind; otherIsFrom: boolean }> = {
  [Role.Parent]: { kind: RelationKind.Parent, otherIsFrom: true },
  [Role.Child]: { kind: RelationKind.Parent, otherIsFrom: false },
  [Role.Partner]: { kind: RelationKind.Partner, otherIsFrom: false },
  [Role.Sibling]: { kind: RelationKind.Sibling, otherIsFrom: false },
  [Role.Mentor]: { kind: RelationKind.Mentor, otherIsFrom: true },
  [Role.Apprentice]: { kind: RelationKind.Mentor, otherIsFrom: false },
  [Role.Liege]: { kind: RelationKind.Liege, otherIsFrom: true },
  [Role.Vassal]: { kind: RelationKind.Liege, otherIsFrom: false },
  [Role.Friend]: { kind: RelationKind.Friend, otherIsFrom: false },
  [Role.Ally]: { kind: RelationKind.Ally, otherIsFrom: false },
  [Role.Rival]: { kind: RelationKind.Rival, otherIsFrom: false },
  [Role.Enemy]: { kind: RelationKind.Enemy, otherIsFrom: false },
  [Role.Other]: { kind: RelationKind.Other, otherIsFrom: false },
};

/** Groups of kinds for the relations view (colors and legend). */
export const Category = {
  Family: "family", Partner: "partner", Guidance: "guidance", Affection: "affection", Conflict: "conflict", Other: "other",
} as const;
export type Category = (typeof Category)[keyof typeof Category];
export const CATEGORY: Record<PersonKind, Category> = {
  [RelationKind.Parent]: Category.Family, [RelationKind.Sibling]: Category.Family, [RelationKind.Partner]: Category.Partner,
  [RelationKind.Mentor]: Category.Guidance, [RelationKind.Liege]: Category.Guidance,
  [RelationKind.Friend]: Category.Affection, [RelationKind.Ally]: Category.Affection,
  [RelationKind.Rival]: Category.Conflict, [RelationKind.Enemy]: Category.Conflict, [RelationKind.Other]: Category.Other,
};
export const FAMILY_KINDS: PersonKind[] = [RelationKind.Parent, RelationKind.Partner, RelationKind.Sibling];

const isPersonKind = (k: string): k is PersonKind => (PERSON_KINDS as readonly string[]).includes(k);

/** Relation between two characters (character ↔ place relations share the table, hence the filter by kind). */
export function isPersonRelation(r: Relation, isPerson: (id: string) => boolean) {
  return isPersonKind(r.kind) && isPerson(r.fromId) && isPerson(r.toId);
}

/** Role of the other person in `r`, seen from `selfId`. */
export function roleOf(r: Relation, selfId: string): Role {
  const otherIsFrom = r.toId === selfId && r.fromId !== selfId;
  const found = (Object.keys(ROLE_DEF) as Role[]).find((role) => ROLE_DEF[role].kind === r.kind && (ROLE_DEF[role].otherIsFrom === otherIsFrom || !directed(r.kind)));
  return found ?? Role.Other;
}

/** The other person in the relation. */
export const otherOf = (r: Relation, selfId: string) => (r.fromId === selfId ? r.toId : r.fromId);

export const directed = (kind: string) => kind === RelationKind.Parent || kind === RelationKind.Mentor || kind === RelationKind.Liege;

/** What to store so that `otherId` plays `role` from the entity `selfId`. */
export function relationFor(role: Role, selfId: string, otherId: string): { kind: PersonKind; fromId: string; toId: string } {
  const def = ROLE_DEF[role];
  return def.otherIsFrom ? { kind: def.kind, fromId: otherId, toId: selfId } : { kind: def.kind, fromId: selfId, toId: otherId };
}

/** Siblings inferred from sharing a father or mother (excluding those already entered as siblings). */
export function inferredSiblings(selfId: string, relations: Relation[]): { id: string; via: string }[] {
  const parents = relations.filter((r) => r.kind === RelationKind.Parent && r.toId === selfId).map((r) => r.fromId);
  const explicit = new Set(relations.filter((r) => r.kind === RelationKind.Sibling && (r.fromId === selfId || r.toId === selfId)).map((r) => otherOf(r, selfId)));
  const out = new Map<string, string>();
  for (const p of parents) {
    for (const r of relations) {
      if (r.kind === RelationKind.Parent && r.fromId === p && r.toId !== selfId && !explicit.has(r.toId) && !out.has(r.toId)) out.set(r.toId, p);
    }
  }
  return [...out].map(([id, via]) => ({ id, via }));
}

/* ---------- Family tree layout ---------- */

export interface TreeNode { id: string; x: number; y: number; gen: number }

/**
 * Tree by generations: each child one row below its parents; partners and siblings
 * on the same row. Within each row, people are placed near their parents (and their children),
 * with partners together. Returns the center of each node.
 */
export function layoutFamily(
  ids: string[],
  relations: Relation[],
  opts: { nodeW: number; gapX: number; rowH: number; name: (id: string) => string },
): Map<string, TreeNode> {
  const set = new Set(ids);
  const fam = relations.filter((r) => FAMILY_KINDS.includes(r.kind as PersonKind) && set.has(r.fromId) && set.has(r.toId) && r.fromId !== r.toId);
  const parentsOf = new Map<string, string[]>();
  const childrenOf = new Map<string, string[]>();
  const partnersOf = new Map<string, string[]>();
  const push = (m: Map<string, string[]>, k: string, v: string) => { const a = m.get(k); if (a) { if (!a.includes(v)) a.push(v); } else m.set(k, [v]); };
  for (const r of fam) {
    if (r.kind === RelationKind.Parent) { push(parentsOf, r.toId, r.fromId); push(childrenOf, r.fromId, r.toId); }
    if (r.kind === RelationKind.Partner) { push(partnersOf, r.fromId, r.toId); push(partnersOf, r.toId, r.fromId); }
  }

  // Generations: only ever raised (max), with an iteration cap in case of odd cycles
  const gen = new Map(ids.map((id) => [id, 0]));
  const g = (id: string) => gen.get(id) ?? 0;
  for (let it = 0, changed = true; changed && it < ids.length * 4 + 8; it++) {
    changed = false;
    const raise = (id: string, v: number) => { if (v > g(id)) { gen.set(id, v); changed = true; } };
    for (const r of fam) {
      if (r.kind === RelationKind.Parent) { raise(r.toId, g(r.fromId) + 1); raise(r.fromId, g(r.toId) - 1); }
      else { const m = Math.max(g(r.fromId), g(r.toId)); raise(r.fromId, m); raise(r.toId, m); }
    }
  }
  const minGen = Math.min(...ids.map(g));
  for (const id of ids) gen.set(id, g(id) - minGen);

  const rows: string[][] = [];
  for (const id of ids) (rows[g(id)] ??= []).push(id);
  for (let i = 0; i < rows.length; i++) rows[i] ??= [];
  const step = opts.nodeW + opts.gapX;
  const x = new Map<string, number>();
  const byName = (a: string, b: string) => opts.name(a).localeCompare(opts.name(b));

  /** Groups a row into partner "units" (connected components), so they stay together. */
  const units = (row: string[]): string[][] => {
    const seen = new Set<string>();
    const out: string[][] = [];
    const inRow = new Set(row);
    for (const id of row) {
      if (seen.has(id)) continue;
      const unit: string[] = [];
      const stack = [id];
      while (stack.length) {
        const cur = stack.pop()!;
        if (seen.has(cur)) continue;
        seen.add(cur); unit.push(cur);
        for (const p of partnersOf.get(cur) ?? []) if (inRow.has(p) && !seen.has(p)) stack.push(p);
      }
      out.push(unit.sort(byName));
    }
    return out;
  };
  const avg = (vals: number[]) => (vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : NaN);
  const place = (row: string[], key: (id: string) => number) => {
    const us = units(row).map((u) => ({ u, k: avg(u.map(key).filter((v) => !Number.isNaN(v))) }));
    us.sort((a, b) => (Number.isNaN(a.k) ? 1 : 0) - (Number.isNaN(b.k) ? 1 : 0) || a.k - b.k || byName(a.u[0], b.u[0]));
    const order = us.flatMap((o) => o.u);
    // Desired position (near parents/children), then spread apart so they don't overlap
    const want = order.map((id, i) => { const k = key(id); return Number.isNaN(k) ? i * step : k; });
    const pos = [...want];
    for (let i = 1; i < pos.length; i++) pos[i] = Math.max(pos[i], pos[i - 1] + step);
    const shift = avg(want) - avg(pos);
    order.forEach((id, i) => x.set(id, pos[i] + (Number.isNaN(shift) ? 0 : shift)));
    return order;
  };
  const fromParents = (id: string) => avg((parentsOf.get(id) ?? []).map((p) => x.get(p) ?? NaN).filter((v) => !Number.isNaN(v)));
  const fromChildren = (id: string) => avg((childrenOf.get(id) ?? []).map((c) => x.get(c) ?? NaN).filter((v) => !Number.isNaN(v)));

  // First pass top-down, then bottom-up, and top-down again
  place(rows[0], () => NaN);
  for (let i = 1; i < rows.length; i++) place(rows[i], fromParents);
  for (let i = rows.length - 2; i >= 0; i--) place(rows[i], fromChildren);
  for (let i = 1; i < rows.length; i++) place(rows[i], (id) => { const p = fromParents(id); return Number.isNaN(p) ? x.get(id) ?? NaN : p; });

  const out = new Map<string, TreeNode>();
  const minX = Math.min(...ids.map((id) => x.get(id) ?? 0));
  for (const id of ids) out.set(id, { id, gen: g(id), x: (x.get(id) ?? 0) - minX + opts.nodeW / 2, y: g(id) * opts.rowH });
  return out;
}

/* ---------- Network layout (all relations) ---------- */

/**
 * Deterministic force-directed network (Fruchterman-Reingold): links attract, people repel each other
 * and a slight gravity keeps loose clusters together. `linkLength` is the ideal distance.
 */
export function layoutNetwork(ids: string[], links: { a: string; b: string }[], opts: { linkLength: number; name: (id: string) => string }) {
  const sorted = [...ids].sort((a, b) => opts.name(a).localeCompare(opts.name(b)));
  const n = sorted.length;
  const k = opts.linkLength;
  const R = k * Math.max(1, Math.sqrt(n) / 1.5);
  const p = new Map(sorted.map((id, i) => [id, { x: R * Math.cos((2 * Math.PI * i) / Math.max(1, n)), y: R * Math.sin((2 * Math.PI * i) / Math.max(1, n)) }]));
  const pairs = links.filter((l) => l.a !== l.b && p.has(l.a) && p.has(l.b));
  const ITER = 500;
  for (let it = 0; it < ITER; it++) {
    const temp = k * 0.6 * (1 - it / ITER) + 0.5;
    const d = new Map(sorted.map((id) => [id, { x: 0, y: 0 }]));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = p.get(sorted[i])!, b = p.get(sorted[j])!;
      let dx = a.x - b.x, dy = a.y - b.y;
      let dist = Math.hypot(dx, dy);
      if (dist < 0.01) { dx = 0.01 * (i - j); dy = 0.01; dist = Math.hypot(dx, dy); }
      const f = (k * k) / dist;
      const da = d.get(sorted[i])!, db = d.get(sorted[j])!;
      da.x += (dx / dist) * f; da.y += (dy / dist) * f;
      db.x -= (dx / dist) * f; db.y -= (dy / dist) * f;
    }
    for (const { a, b } of pairs) {
      const pa = p.get(a)!, pb = p.get(b)!;
      const dx = pa.x - pb.x, dy = pa.y - pb.y;
      const dist = Math.max(0.01, Math.hypot(dx, dy));
      const f = (dist * dist) / k;
      const da = d.get(a)!, db = d.get(b)!;
      da.x -= (dx / dist) * f; da.y -= (dy / dist) * f;
      db.x += (dx / dist) * f; db.y += (dy / dist) * f;
    }
    for (const id of sorted) {
      const q = p.get(id)!, dd = d.get(id)!;
      const dist0 = Math.hypot(q.x, q.y);
      // Gravity toward the center (grows with distance, like a weak spring)
      dd.x -= q.x * 0.04 * (dist0 / k); dd.y -= q.y * 0.04 * (dist0 / k);
      const len = Math.max(0.01, Math.hypot(dd.x, dd.y));
      const step = Math.min(len, temp);
      q.x += (dd.x / len) * step; q.y += (dd.y / len) * step;
    }
  }
  // Screens are wide: rotate so the network's longest axis ends up horizontal
  if (n > 2) {
    const pts = [...p.values()];
    const cx = pts.reduce((t, q) => t + q.x, 0) / n, cy = pts.reduce((t, q) => t + q.y, 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    for (const q of pts) { const dx = q.x - cx, dy = q.y - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const c = Math.cos(-angle), sn = Math.sin(-angle);
    for (const q of pts) { const dx = q.x - cx, dy = q.y - cy; q.x = dx * c - dy * sn; q.y = dx * sn + dy * c; }
  }
  return p;
}
