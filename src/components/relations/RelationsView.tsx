import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Maximize } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { CATEGORY, FAMILY_KINDS, isPersonRelation, layoutFamily, layoutNetwork, otherOf, roleOf, Category, type PersonKind } from "../../model/kinship";
import type { Relation } from "../../model/types";
import { IconButton, Segmented, avatarTone, initials } from "../../ui";
import { EntityType } from "../../model/entities";
import { RelationKind } from "../../model/relations";
import { useEntitiesOfTypeById } from "../../hooks/useEntities";
import { groupBy } from "../../lib/collections";

const NODE_W = 164;
const NODE_H = 44;
const ROW_H = 120;
const GAP_X = 36;
type Mode = "tree" | "all";
const CATEGORIES: Category[] = Object.values(Category);

/** Truncates a name so it fits in the card (measures with the same font). */
const measure = (() => {
  let ctx: CanvasRenderingContext2D | null = null;
  return (text: string, max: number) => {
    ctx ??= document.createElement("canvas").getContext("2d");
    if (!ctx) return text;
    ctx.font = `600 13px "Inter Variable", system-ui, sans-serif`;
    if (ctx.measureText(text).width <= max) return text;
    let s = text;
    while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
    return s.trimEnd() + "…";
  };
})();

interface View { k: number; x: number; y: number }

export function RelationsView({ focus }: { focus?: string }) {
  const t = useT();
  const relations = useApp((s) => s.relations);
  const select = useApp((s) => s.select);
  const [mode, setMode] = useState<Mode>("tree");
  const [hidden, setHidden] = useState<Set<Category>>(new Set());
  const [hover, setHover] = useState<string | null>(null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });

  const people = useEntitiesOfTypeById(EntityType.Character);
  const name = useCallback((id: string) => people.get(id)?.name || t.common.unnamed, [people, t]);
  const personRels = useMemo(() => relations.filter((r) => isPersonRelation(r, (id) => people.has(id)) && r.fromId !== r.toId), [relations, people]);

  // Which links and people are shown in each mode
  const shownRels = useMemo(
    () => (mode === "tree" ? personRels.filter((r) => FAMILY_KINDS.includes(r.kind as PersonKind)) : personRels.filter((r) => !hidden.has(CATEGORY[r.kind as PersonKind]))),
    [mode, personRels, hidden],
  );
  const ids = useMemo(() => {
    const s = new Set<string>();
    const base = mode === "tree" ? shownRels : personRels;
    for (const r of base) { s.add(r.fromId); s.add(r.toId); }
    return [...s];
  }, [mode, shownRels, personRels]);
  const isolated = people.size - new Set(personRels.flatMap((r) => [r.fromId, r.toId])).size;

  const pos = useMemo(() => {
    if (mode === "tree") return layoutFamily(ids, shownRels, { nodeW: NODE_W, gapX: GAP_X, rowH: ROW_H, name });
    // The network uses all links for layout (so it doesn't jump when a category is hidden)
    return layoutNetwork(ids, personRels.map((r) => ({ a: r.fromId, b: r.toId })), { linkLength: 240, name });
  }, [mode, ids, shownRels, personRels, name]);

  // Stage size
  useLayoutEffect(() => {
    const el = stage;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [stage]);

  const fit = useCallback(() => {
    const pts = [...pos.values()];
    if (!pts.length) return;
    const minX = Math.min(...pts.map((p) => p.x)) - NODE_W / 2 - 40, maxX = Math.max(...pts.map((p) => p.x)) + NODE_W / 2 + 40;
    const minY = Math.min(...pts.map((p) => p.y)) - NODE_H / 2 - 50, maxY = Math.max(...pts.map((p) => p.y)) + NODE_H / 2 + 40;
    // The legend sits on top (in the network) and the help at the bottom: don't fit content underneath them
    const top = mode === "all" ? 64 : 0, bottom = 32;
    const h = Math.max(100, size.h - top - bottom);
    const k = Math.min(1.25, Math.max(0.15, Math.min(size.w / (maxX - minX), h / (maxY - minY))));
    setView({ k, x: size.w / 2 - ((minX + maxX) / 2) * k, y: top + h / 2 - ((minY + maxY) / 2) * k });
  }, [pos, size, mode]);
  // Fit to view when the mode, data or size changes
  useEffect(() => { fit(); }, [fit]);

  // Drag to pan and wheel to zoom
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean; person: string | null } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // The node is grabbed here: with pointer capture, the "pointerup" reaches the stage
    const person = (e.target as Element).closest("[data-person]")?.getAttribute("data-person") ?? null;
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, person };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) {
      // Click without dragging: opens the character's entry, or clears the highlight if it was on the background
      if (d.person) select({ kind: "entity", id: d.person });
      else if (focus) select({ kind: "relations" });
    }
  };
  useEffect(() => {
    const el = stage;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      setView((v) => {
        const k = Math.min(2.5, Math.max(0.2, v.k * Math.exp(-e.deltaY * 0.0015)));
        return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [stage]);

  const active = hover ?? (focus && pos.has(focus) ? focus : null);
  const neighbors = useMemo(() => {
    if (!active) return null;
    const s = new Set([active]);
    for (const r of shownRels) if (r.fromId === active || r.toId === active) s.add(otherOf(r, active));
    return s;
  }, [active, shownRels]);
  const touches = (r: Relation) => !!active && (r.fromId === active || r.toId === active);

  if (people.size === 0 || personRels.length === 0) {
    return (
      <div className="rel-view">
        <Header mode={mode} setMode={setMode} onFit={fit} />
        <div className="rel-empty">
          <p className="rel-empty__title">{t.people.emptyView}</p>
          <p>{t.people.emptyViewHint}</p>
        </div>
      </div>
    );
  }

  const P = (id: string) => pos.get(id)!;
  const edgeClass = (r: Relation) =>
    `rel-edge rel-edge--${CATEGORY[r.kind as PersonKind]} ${active ? (touches(r) ? "is-active" : "is-dim") : ""}`;

  /* ---- Tree links: parents → children with elbow lines; partners side by side; standalone siblings with an arc ---- */
  const treeEdges = () => {
    const out: React.ReactNode[] = [];
    const parentsOf = new Map(
      [...groupBy(shownRels.filter((r) => r.kind === RelationKind.Parent), (r) => r.toId)].map(([kid, rs]) => [kid, rs.map((r) => r.fromId)]),
    );
    // A "family" = same set of parents
    const families = new Map<string, { parents: string[]; kids: string[] }>();
    for (const [kid, ps] of parentsOf) {
      const key = [...ps].sort().join("|");
      const f = families.get(key) ?? { parents: [...ps].sort(), kids: [] };
      f.kids.push(kid);
      families.set(key, f);
    }
    for (const [key, f] of families) {
      const px = f.parents.reduce((n, p) => n + P(p).x, 0) / f.parents.length;
      const py = Math.max(...f.parents.map((p) => P(p).y)) + NODE_H / 2;
      const kidsTop = Math.min(...f.kids.map((k) => P(k).y)) - NODE_H / 2;
      const midY = py + (kidsTop - py) / 2;
      const xs = [px, ...f.kids.map((k) => P(k).x)];
      const lit = !!active && (f.parents.includes(active) || f.kids.includes(active));
      const cls = `rel-edge rel-edge--family rel-edge--tree ${active ? (lit ? "is-active" : "is-dim") : ""}`;
      out.push(
        <path key={`fam:${key}`} className={cls}
          d={`M${px},${py} V${midY} M${Math.min(...xs)},${midY} H${Math.max(...xs)} ${f.kids.map((k) => `M${P(k).x},${midY} V${P(k).y - NODE_H / 2}`).join(" ")}`} />,
      );
    }
    for (const r of shownRels) {
      if (r.kind === RelationKind.Parent) continue;
      const a = P(r.fromId), b = P(r.toId);
      const [l, rr] = a.x <= b.x ? [a, b] : [b, a];
      if (r.kind === RelationKind.Partner && Math.abs(a.y - b.y) < 1 && rr.x - l.x <= NODE_W + GAP_X + 1) {
        out.push(<path key={r.id} className={`${edgeClass(r)} rel-edge--couple`} d={`M${l.x + NODE_W / 2},${l.y} H${rr.x - NODE_W / 2}`} />);
      } else {
        const top = Math.min(l.y, rr.y) - NODE_H / 2;
        out.push(<path key={r.id} className={`${edgeClass(r)} ${r.kind === RelationKind.Sibling ? "rel-edge--dashed" : ""}`} d={`M${l.x},${l.y - NODE_H / 2} C${l.x},${top - 36} ${rr.x},${top - 36} ${rr.x},${rr.y - NODE_H / 2}`} />);
      }
    }
    return out;
  };

  /* ---- Network: one smooth curve per link (if there are two between the same people, they are spread apart) ---- */
  const networkEdges = () => {
    const seen = new Map<string, number>();
    return shownRels.map((r) => {
      const a = P(r.fromId), b = P(r.toId);
      const pair = [r.fromId, r.toId].sort().join("|");
      const n = seen.get(pair) ?? 0;
      seen.set(pair, n + 1);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const bend = n === 0 ? 0 : (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 38;
      const cx = mx + (-(b.y - a.y) / len) * bend, cy = my + ((b.x - a.x) / len) * bend;
      return <path key={r.id} className={edgeClass(r)} d={`M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}`} />;
    });
  };

  // Link labels for the active person: each neighbor's role, next to that neighbor
  const labels = () => {
    if (!active) return null;
    const out: React.ReactNode[] = [];
    const done = new Set<string>();
    for (const r of shownRels) {
      if (!touches(r)) continue;
      const other = otherOf(r, active);
      const key = `${other}:${roleOf(r, active)}`;
      if (done.has(key)) continue;
      done.add(key);
      const o = P(other);
      const text = r.kind === RelationKind.Other && r.note.trim() ? r.note.trim() : t.people.short[roleOf(r, active)];
      const count = [...done].filter((k) => k.startsWith(`${other}:`)).length - 1;
      out.push(
        <g key={key} className={`rel-tag rel-tag--${CATEGORY[r.kind as PersonKind]}`} transform={`translate(${o.x},${o.y - NODE_H / 2 - 12 - count * 22})`}>
          <rect x={-measureTag(text) / 2 - 8} y={-10} width={measureTag(text) + 16} height={20} rx={10} />
          <text textAnchor="middle" dy="0.35em">{text}</text>
        </g>,
      );
    }
    return out;
  };

  return (
    <div className="rel-view">
      <Header mode={mode} setMode={setMode} onFit={fit} />
      <div
        ref={setStage}
        className="rel-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; }}
      >
        {mode === "tree" && ids.length === 0 ? (
          <div className="rel-empty"><p>{t.people.emptyTree}</p></div>
        ) : (
          <svg className="rel-svg" width="100%" height="100%">
            <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
              <g className="rel-edges">{mode === "tree" ? treeEdges() : networkEdges()}</g>
              {ids.map((id) => {
                const p = P(id);
                const label = name(id);
                const dim = neighbors && !neighbors.has(id);
                return (
                  <g
                    key={id}
                    data-person={id}
                    className={`rel-node ${id === active ? "is-active" : ""} ${id === focus ? "is-focus" : ""} ${dim ? "is-dim" : ""}`}
                    transform={`translate(${p.x - NODE_W / 2},${p.y - NODE_H / 2})`}
                    onPointerEnter={() => setHover(id)}
                    onPointerLeave={() => setHover((h) => (h === id ? null : h))}
                  >
                    <rect className="rel-node__card" width={NODE_W} height={NODE_H} rx={10} />
                    <circle cx={22} cy={NODE_H / 2} r={13} fill={avatarTone(label)} />
                    <text className="rel-node__initials" x={22} y={NODE_H / 2} dy="0.35em" textAnchor="middle">{initials(label)}</text>
                    <text className="rel-node__name" x={44} y={NODE_H / 2} dy="0.35em">{measure(label, NODE_W - 54)}</text>
                  </g>
                );
              })}
              <g className="rel-tags">{labels()}</g>
            </g>
          </svg>
        )}

        {mode === "all" && (
          <div className="rel-legend">
            {CATEGORIES.filter((c) => personRels.some((r) => CATEGORY[r.kind as PersonKind] === c)).map((c) => (
              <button
                key={c}
                className={`rel-legend__item ${hidden.has(c) ? "is-off" : ""}`}
                aria-pressed={!hidden.has(c)}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(c)) n.delete(c); else n.add(c); return n; })}
              >
                <span className={`rel-legend__swatch rel-edge--${c}`} />
                {t.people.categories[c]}
              </button>
            ))}
          </div>
        )}
        <div className="rel-foot">
          <span>{t.people.hint}</span>
          {isolated > 0 && <span className="rel-foot__muted">{t.people.noRelations(isolated)}</span>}
        </div>
      </div>
    </div>
  );
}

const measureTag = (() => {
  let ctx: CanvasRenderingContext2D | null = null;
  return (text: string) => {
    ctx ??= document.createElement("canvas").getContext("2d");
    if (!ctx) return text.length * 6.5;
    ctx.font = `600 11px "Inter Variable", system-ui, sans-serif`;
    return ctx.measureText(text).width;
  };
})();

function Header({ mode, setMode, onFit }: { mode: Mode; setMode: (m: Mode) => void; onFit: () => void }) {
  const t = useT();
  return (
    <header className="rel-head">
      <h1 className="rel-title">{t.people.title}</h1>
      <Segmented<Mode>
        size="sm"
        value={mode}
        ariaLabel={t.people.title}
        options={[{ value: "tree", label: t.people.modes.tree }, { value: "all", label: t.people.modes.all }]}
        onChange={setMode}
      />
      <span className="rel-head__spacer" />
      <IconButton label={t.people.fit} icon={<Maximize size={15} />} onClick={onFit} />
    </header>
  );
}
