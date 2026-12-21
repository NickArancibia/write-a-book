import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AreaLabel, GhostLabel, MapText } from "./CanvasLabels";
import type { LucideIcon } from "lucide-react";
import type { Texture } from "./kinds";
import { RegionShape, type MapMeta, type Region } from "../model/types";
import {
  area, bboxAll, closestPointOnSegment, pointInPolygon, insertSharedVertex, labelPoint, moveSharedVertex, nearestVertex, removeSharedVertex,
  anchorOf, ringsToPath, rotateAround, scaleAround, simplify, smoothPath, transformRegions, translate, unionRings, type Pt,
} from "./geometry";

/**
 * select = arrow · hand = hand · draw = polygon point by point · pencil = freehand area
 * place = put down a point place (city…) · line = trace a river or road · text = put down free text
 */
export type Tool = "select" | "hand" | "draw" | "pencil" | "place" | "line" | "text";

export interface CanvasHandle {
  zoomBy: (factor: number) => void;
  fit: () => void;
}

interface Props {
  map: MapMeta;
  regions: Region[];
  /** entityId → name (for labels) */
  names: Map<string, string>;
  /** entityId → icon (markers for point places) */
  icons: Map<string, LucideIcon>;
  /** regionId → texture (forests, lakes): filled with a pattern and drawn above territories */
  textures: Map<string, Texture>;
  /** What is about to be placed: drawn stuck to the cursor so you can see what it is */
  ghost: { icon: LucideIcon; label: string; hint: string; shape: "point" | "line" | "text"; size?: number } | null;
  /**
   * Regions containing others on this map → the "leaf" regions inside them.
   * A container is drawn as the outline of the union of its parts (not with its stored shape).
   */
  containerParts: Map<string, Set<string>>;
  tool: Tool;
  selectedIds: Set<string>;
  /** Width (px) covered by the right panel: the selection is kept in view outside that zone */
  rightInset: number;
  /** Selected region + the ones it contains (transformed together) */
  groupIds: Set<string>;
  /** "Edit shape" mode (vertices) instead of "transform" (bounding box) */
  editingShape: boolean;
  onEnterEditShape: () => void;
  /** Preview for "Dividir" (Split) / "Generar territorio" (Generate territory) */
  preview: { outline?: Pt[]; cells: Pt[][]; colors: string[] } | null;
  onSelect: (ids: string[], mode: "replace" | "toggle" | "add") => void;
  onHover: (h: { regionId: string; x: number; y: number } | null) => void;
  onCommit: (next: Region[]) => void;
  onDrawComplete: (points: Pt[], shape: "area" | "point" | "line" | "text") => void;
  onDrawCancel: () => void;
}

interface View { x: number; y: number; k: number }

const CLICK_SLOP = 4; // px before treating it as a drag

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const HANDLE_CURSOR: Record<Handle, string> = {
  nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize",
};
type Box = { minX: number; minY: number; maxX: number; maxY: number };
const handlePos = (h: Handle, b: Box): Pt => [
  h.includes("w") ? b.minX : h.includes("e") ? b.maxX : (b.minX + b.maxX) / 2,
  h.includes("n") ? b.minY : h.includes("s") ? b.maxY : (b.minY + b.maxY) / 2,
];
const SNAP_PX = 10;
const MIN_K = 0.05;
const MAX_K = 20;

export const MapCanvas = forwardRef<CanvasHandle, Props>(function MapCanvas(p, ref) {
  const svgRef = useRef<SVGSVGElement>(null);
  // null until the canvas is really measured (fitting earlier gave a tiny map)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const [draft, setDraft] = useState<Region[] | null>(null); // geometry during a vertex drag
  const [drawPts, setDrawPts] = useState<Pt[]>([]);
  const [stroke, setStroke] = useState<Pt[]>([]);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const gesture = useRef<
    | { kind: "pan-or-click"; sx: number; sy: number; view: View; moved: boolean; regionId: string | null; button: number }
    | { kind: "vertex"; from: Pt; base: Region[] }
    | { kind: "stroke" }
    | { kind: "move"; sx: number; sy: number; base: Region[]; moved: boolean; regionId: string; wasSelected: boolean }
    | { kind: "toggle"; regionId: string }
    | { kind: "marquee"; sx: number; sy: number; start: Pt; moved: boolean; additive: boolean }
    | { kind: "scale"; handle: Handle; box: Box; base: Region[] }
    | { kind: "rotate"; center: Pt; start: number; base: Region[] }
    | { kind: "label"; regionId: string; sx: number; sy: number; from: Pt; base: Region[] }
    | null
  >(null);

  const shown = draft ?? p.regions;
  const [marquee, setMarquee] = useState<{ a: Pt; b: Pt } | null>(null);
  const isContainer = (id: string) => p.containerParts.has(id);

  /* ---------- Coordinates and zoom ---------- */

  const toMap = useCallback((cx: number, cy: number): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return [(cx - r.left - v.x) / v.k, (cy - r.top - v.y) / v.k];
  }, []);

  const fit = useCallback(() => {
    if (!sizeRef.current) return;
    const { w, h } = sizeRef.current;
    const k = Math.min(w / p.map.width, h / p.map.height) * 0.9;
    setView({ k, x: (w - p.map.width * k) / 2, y: (h - p.map.height * k) / 2 });
  }, [p.map.width, p.map.height]);

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setView((v) => {
      const k = Math.max(MIN_K, Math.min(MAX_K, v.k * factor));
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  }, []);

  useImperativeHandle(ref, () => ({
    zoomBy: (f) => zoomAt(f, (sizeRef.current?.w ?? 0) / 2, (sizeRef.current?.h ?? 0) / 2),
    fit,
  }), [zoomAt, fit]);

  const sizeRef = useRef(size);
  sizeRef.current = size;
  const fitted = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = svgRef.current!;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Fit when opening the map (and when its size changes)
  useEffect(() => {
    const key = `${p.map.id}:${p.map.width}x${p.map.height}`;
    if (size && fitted.current !== key) { fitted.current = key; fit(); }
  }, [p.map.id, p.map.width, p.map.height, size, fit]);

  // Wheel: zoom around the cursor (non-passive listener so scrolling can be prevented)
  useEffect(() => {
    const el = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // On select (or when a panel opens), pan the view if the selection got covered
  useEffect(() => {
    if (!sizeRef.current || (!p.selectedIds.size && !p.preview)) return;
    const polys = p.preview?.outline
      ? [p.preview.outline]
      : p.regions.filter((r) => p.groupIds.has(r.id) && !p.containerParts.has(r.id)).map((r) => r.points);
    if (!polys.length) return;
    const b = bboxAll(polys);
    const v = viewRef.current;
    const right = b.maxX * v.k + v.x;
    const left = b.minX * v.k + v.x;
    const limit = sizeRef.current.w - p.rightInset - 24;
    if (right > limit) {
      const shift = Math.min(right - limit, Math.max(0, left - 24));
      if (shift > 0) setView({ ...v, x: v.x - shift });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [[...p.selectedIds].join(","), p.rightInset, !!p.preview?.outline, p.map.width]);

  /* ---------- Keyboard (drawing and panning with space) ---------- */

  const completeDraw = useCallback(() => {
    if (drawPts.length >= 3) { p.onDrawComplete(drawPts, "area"); setDrawPts([]); }
  }, [drawPts, p]);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => (e.target as HTMLElement)?.closest?.("input:not([type=checkbox]), textarea, [contenteditable=true]");
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.code === "Space") { setSpaceDown(true); e.preventDefault(); }
      if ((p.tool === "pencil" || p.tool === "line" || p.tool === "place") && e.key === "Escape") { e.preventDefault(); setStroke([]); gesture.current = null; p.onDrawCancel(); return; }
      if (p.tool !== "draw") return;
      if (e.key === "Enter") { e.preventDefault(); completeDraw(); }
      if (e.key === "Backspace") { e.preventDefault(); setDrawPts((pts) => pts.slice(0, -1)); }
      if (e.key === "Escape") {
        e.preventDefault();
        if (drawPts.length) setDrawPts([]);
        else p.onDrawCancel();
      }
    };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") setSpaceDown(false); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [p, completeDraw, drawPts.length]);

  useEffect(() => { if (p.tool !== "draw") setDrawPts([]); }, [p.tool]);

  /* ---------- Pointer ---------- */

  const snap = (pt: Pt): Pt => {
    const near = nearestVertex(p.regions, pt, SNAP_PX / viewRef.current.k);
    return near ? [near[0], near[1]] : pt;
  };

  const onPointerDown = (e: React.PointerEvent, regionId: string | null) => {
    if (e.button === 2) return;
    if ((p.tool === "pencil" || p.tool === "line") && e.button === 0 && !spaceDown) {
      e.stopPropagation();
      svgRef.current!.setPointerCapture(e.pointerId);
      gesture.current = { kind: "stroke" };
      setStroke([toMap(e.clientX, e.clientY)]);
      return;
    }
    svgRef.current!.setPointerCapture(e.pointerId);
    const panning = p.tool === "hand" || spaceDown || e.button === 1;
    if (!panning && p.tool === "select" && !p.preview && e.button === 0) {
      e.stopPropagation();
      if (regionId && e.shiftKey) {
        gesture.current = { kind: "toggle", regionId };
        return;
      }
      if (regionId && !p.editingShape) {
        // Pressing on a region selects it (if it wasn't) and lets you drag it right away
        const wasSelected = p.groupIds.has(regionId);
        if (!wasSelected) p.onSelect([regionId], "replace");
        gesture.current = { kind: "move", sx: e.clientX, sy: e.clientY, base: p.regions, moved: false, regionId, wasSelected };
        return;
      }
      if (!regionId) {
        // Background: selection rectangle
        gesture.current = { kind: "marquee", sx: e.clientX, sy: e.clientY, start: toMap(e.clientX, e.clientY), moved: false, additive: e.shiftKey };
        return;
      }
    }
    gesture.current = { kind: "pan-or-click", sx: e.clientX, sy: e.clientY, view: viewRef.current, moved: false, regionId, button: e.button };
    e.stopPropagation();
  };

  // Group box: only from visible shapes (containers are drawn from their parts)
  const groupBox = (regions: Region[]): Box =>
    bboxAll(regions.filter((r) => p.groupIds.has(r.id) && !isContainer(r.id)).map((r) => r.points));

  const onHandleDown = (e: React.PointerEvent, handle: Handle) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    svgRef.current!.setPointerCapture(e.pointerId);
    gesture.current = { kind: "scale", handle, box: groupBox(p.regions), base: p.regions };
  };

  const onRotateDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    svgRef.current!.setPointerCapture(e.pointerId);
    const b = groupBox(p.regions);
    const center: Pt = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
    const [x, y] = toMap(e.clientX, e.clientY);
    gesture.current = { kind: "rotate", center, start: Math.atan2(y - center[1], x - center[0]), base: p.regions };
  };

  /** Drag the name of a selected area (it stays where it is dropped) */
  const onLabelDown = (e: React.PointerEvent, regionId: string, from: Pt) => {
    if (e.button !== 0 || spaceDown) return;
    e.stopPropagation();
    svgRef.current!.setPointerCapture(e.pointerId);
    p.onHover(null);
    gesture.current = { kind: "label", regionId, sx: e.clientX, sy: e.clientY, from, base: p.regions };
  };

  const onVertexDown = (e: React.PointerEvent, pt: Pt) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    svgRef.current!.setPointerCapture(e.pointerId);
    gesture.current = { kind: "vertex", from: pt, base: p.regions };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (p.tool === "draw") setCursor(snap(toMap(e.clientX, e.clientY)));
    else if (p.tool === "place" || p.tool === "line" || p.tool === "pencil" || p.tool === "text") setCursor(toMap(e.clientX, e.clientY));
    if (!g) return;
    if (g.kind === "stroke") {
      const pt = toMap(e.clientX, e.clientY);
      setStroke((s) => {
        const last = s[s.length - 1];
        return last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) * viewRef.current.k < 3 ? s : [...s, pt];
      });
      return;
    }
    if (g.kind === "toggle") return;
    if (g.kind === "marquee") {
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < CLICK_SLOP) return;
      g.moved = true;
      setMarquee({ a: g.start, b: toMap(e.clientX, e.clientY) });
      return;
    }
    if (g.kind === "move") {
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < CLICK_SLOP) return;
      g.moved = true;
      p.onHover(null);
      const k = viewRef.current.k;
      // Just selected: the group may not have updated yet
      const ids = p.groupIds.has(g.regionId) ? p.groupIds : new Set([g.regionId]);
      setDraft(transformRegions(g.base, ids, translate((e.clientX - g.sx) / k, (e.clientY - g.sy) / k)));
      return;
    }
    if (g.kind === "scale") {
      const [px, py] = toMap(e.clientX, e.clientY);
      const { box, handle } = g;
      const anchor: Pt = [
        handle.includes("w") ? box.maxX : box.minX,
        handle.includes("n") ? box.maxY : box.minY,
      ];
      const from = handlePos(handle, box);
      let sx = handle.includes("e") || handle.includes("w") ? (px - anchor[0]) / (from[0] - anchor[0] || 1) : 1;
      let sy = handle.includes("n") || handle.includes("s") ? (py - anchor[1]) / (from[1] - anchor[1] || 1) : 1;
      // Corners: proportional (Shift = free)
      if (handle.length === 2 && !e.shiftKey) sx = sy = Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy;
      sx = Math.max(0.05, sx);
      sy = Math.max(0.05, sy);
      setDraft(transformRegions(g.base, p.groupIds, scaleAround(sx, sy, anchor)));
      return;
    }
    if (g.kind === "rotate") {
      const [x, y] = toMap(e.clientX, e.clientY);
      let angle = Math.atan2(y - g.center[1], x - g.center[0]) - g.start;
      if (e.shiftKey) angle = Math.round(angle / (Math.PI / 12)) * (Math.PI / 12);
      setDraft(transformRegions(g.base, p.groupIds, rotateAround(angle, g.center)));
      return;
    }
    if (g.kind === "label") {
      const k = viewRef.current.k;
      const at: Pt = [Math.round((g.from[0] + (e.clientX - g.sx) / k) * 100) / 100, Math.round((g.from[1] + (e.clientY - g.sy) / k) * 100) / 100];
      setDraft(g.base.map((r) => (r.id === g.regionId ? { ...r, labelAt: at } : r)));
      return;
    }
    if (g.kind === "vertex") {
      const [mx, my] = toMap(e.clientX, e.clientY);
      setDraft(moveSharedVertex(g.base, g.from, [Math.round(mx * 100) / 100, Math.round(my * 100) / 100]));
      return;
    }
    const dx = e.clientX - g.sx;
    const dy = e.clientY - g.sy;
    if (!g.moved && Math.hypot(dx, dy) < CLICK_SLOP) return;
    // In drawing mode, panning only with space or the middle button
    if (p.tool === "draw" && !spaceDown && g.button !== 1) return;
    g.moved = true;
    p.onHover(null);
    setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === "stroke") {
      // On release: simplify the stroke (area: closed · line: left open)
      const k = viewRef.current.k;
      const simple = simplify(stroke, 2.5 / k).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as Pt);
      setStroke([]);
      if (p.tool === "line") {
        const len = simple.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - simple[i][0], q[1] - simple[i][1]), 0);
        if (simple.length >= 2 && len * k > 20) p.onDrawComplete(simple, "line");
      } else if (simple.length >= 3 && area(simple) * k ** 2 > 400) {
        p.onDrawComplete(simple, "area");
      }
      return;
    }
    if (g.kind === "toggle") { p.onSelect([g.regionId], "toggle"); return; }
    if (g.kind === "marquee") {
      setMarquee(null);
      if (!g.moved) { if (!g.additive) p.onSelect([], "replace"); return; }
      const end = toMap(e.clientX, e.clientY);
      const [x1, x2] = [Math.min(g.start[0], end[0]), Math.max(g.start[0], end[0])];
      const [y1, y2] = [Math.min(g.start[1], end[1]), Math.max(g.start[1], end[1])];
      // Select whatever has its center inside the rectangle (containers, if all their parts are inside)
      const inside = (r: Region) => { const [x, y] = anchorOf(r.shape, r.points); return x >= x1 && x <= x2 && y >= y1 && y <= y2; };
      const leaves = p.regions.filter((r) => !isContainer(r.id) && inside(r)).map((r) => r.id);
      const leafSet = new Set(leaves);
      const containers = [...p.containerParts].filter(([, parts]) => [...parts].every((id) => leafSet.has(id))).map(([id]) => id);
      p.onSelect([...containers, ...leaves], g.additive ? "add" : "replace");
      return;
    }
    if (g.kind === "move" && !g.moved) {
      // It was a click on something already selected: keep only that (e.g. a province inside the nation)
      if (g.wasSelected) p.onSelect([g.regionId], "replace");
      return;
    }
    if (g.kind === "move" || g.kind === "scale" || g.kind === "rotate" || g.kind === "vertex" || g.kind === "label") {
      if (draft) p.onCommit(draft);
      setDraft(null);
      return;
    }
    if (g.moved) return;
    if (p.tool === "hand") return;
    if (p.tool === "place" || p.tool === "text") {
      const [x, y] = toMap(e.clientX, e.clientY);
      p.onDrawComplete([[Math.round(x * 100) / 100, Math.round(y * 100) / 100]], p.tool === "text" ? "text" : "point");
      return;
    }
    if (p.tool === "draw") {
      const pt = snap(toMap(e.clientX, e.clientY));
      const first = drawPts[0];
      if (first && drawPts.length >= 3 && Math.hypot(first[0] - pt[0], first[1] - pt[1]) * viewRef.current.k <= SNAP_PX) {
        completeDraw();
      } else {
        setDrawPts((pts) => [...pts, pt]);
      }
      return;
    }
    if (p.tool === "select") p.onSelect(g.regionId ? [g.regionId] : [], "replace");
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (p.tool !== "select" || p.selectedIds.size !== 1) return;
    if (!p.editingShape) {
      p.onEnterEditShape();
      return;
    }
    const sel = p.regions.find((r) => p.selectedIds.has(r.id));
    if (!sel) return;
    const pt = toMap(e.clientX, e.clientY);
    let best: { a: Pt; b: Pt; at: Pt; dist: number } | null = null;
    sel.points.forEach((a, i) => {
      if (sel.shape === RegionShape.Line && i === sel.points.length - 1) return; // a line doesn't close
      const b = sel.points[(i + 1) % sel.points.length];
      const c = closestPointOnSegment(pt, a, b);
      if (!best || c.dist < best.dist) best = { a, b, at: c.point, dist: c.dist };
    });
    const hit = best as { a: Pt; b: Pt; at: Pt; dist: number } | null;
    if (hit && hit.dist * viewRef.current.k <= 10) p.onCommit(insertSharedVertex(p.regions, hit.a, hit.b, hit.at));
  };

  const onVertexContext = (e: React.MouseEvent, pt: Pt) => {
    e.preventDefault();
    e.stopPropagation();
    p.onCommit(removeSharedVertex(p.regions, pt));
  };

  /* ---------- Render ---------- */

  // Territories first (largest to smallest), then natural areas on top
  const ordered = useMemo(
    () => shown
      .filter((r) => r.shape === RegionShape.Area && !p.containerParts.has(r.id))
      .sort((a, b) => Number(p.textures.has(a.id)) - Number(p.textures.has(b.id)) || area(b.points) - area(a.points)),
    [shown, p.containerParts, p.textures],
  );
  const lines = shown.filter((r) => r.shape === RegionShape.Line && r.points.length >= 2);
  const points = shown.filter((r) => r.shape === RegionShape.Point && r.points.length >= 1);
  const regionEvents = (r: Region) => ({
    onPointerDown: (e: React.PointerEvent) => onPointerDown(e, r.id),
    onPointerEnter: (e: React.PointerEvent) => !gesture.current && p.tool === "select" && p.onHover({ regionId: r.id, x: e.clientX, y: e.clientY }),
    onPointerMove: (e: React.PointerEvent) => !gesture.current && p.tool === "select" && p.onHover({ regionId: r.id, x: e.clientX, y: e.clientY }),
    onPointerLeave: () => p.onHover(null),
  });
  // Each container's outline = union of its parts (follows the provinces if they move)
  const outlines = useMemo(
    () => [...p.containerParts].map(([id, parts]) => ({
      id,
      d: ringsToPath(unionRings(shown.filter((r) => parts.has(r.id)).map((r) => r.points))),
    })),
    [shown, p.containerParts],
  );
  const hasSelection = p.selectedIds.size > 0;
  const selected = p.selectedIds.size === 1 ? shown.find((r) => p.selectedIds.has(r.id)) ?? null : null;
  const anySelected = p.selectedIds.size > 0 ? shown.find((r) => p.selectedIds.has(r.id)) ?? null : null;
  const k = view.k;
  const panning = gesture.current?.kind === "pan-or-click" && gesture.current.moved;
  const cursorStyle = panning ? "grabbing"
    : spaceDown || p.tool === "hand" ? "grab"
    : p.tool === "place" && p.ghost && cursor ? "none" // the ghost marker is the cursor
    : p.tool === "text" ? "text"
    : p.tool !== "select" ? "crosshair" : "default";
  const inv = 1 / k; // to draw things at a constant screen size
  const ptsAttr = (pts: Pt[]) => pts.map((q) => `${q[0]},${q[1]}`).join(" ");

  return (
    <svg
      ref={svgRef}
      className={`map-canvas tool-${p.tool}`}
      style={{ cursor: cursorStyle }}
      onPointerDown={(e) => onPointerDown(e, null)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => { setCursor(null); p.onHover(null); }}
      onDoubleClick={onDoubleClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      <defs>
        <pattern id="map-dots" width="40" height="40" patternUnits="userSpaceOnUse">
          <circle cx="20" cy="20" r="1.4" className="map-dot" />
        </pattern>
        {/* Forest: staggered treetops on green */}
        <pattern id="tex-forest" width="36" height="30" patternUnits="userSpaceOnUse">
          <rect width="36" height="30" className="tex-forest__bg" />
          {[[9, 9], [27, 24], [27, -6], [-9, 24]].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <rect x={-1.1} y={3} width={2.2} height={5.5} className="tex-forest__trunk" />
              <circle r={6.2} className="tex-forest__crown" />
              <circle r={2.4} cx={-2} cy={-2.1} className="tex-forest__light" />
            </g>
          ))}
        </pattern>
        {/* Water: ripples on blue */}
        <pattern id="tex-water" width="48" height="22" patternUnits="userSpaceOnUse">
          <rect width="48" height="22" className="tex-water__bg" />
          <path d="M3 8 q5.5 -4 11 0 t11 0" className="tex-water__wave" />
          <path d="M27 18 q5.5 -4 11 0 t11 0" className="tex-water__wave" />
        </pattern>
      </defs>
      <g className="viewport" transform={`translate(${view.x} ${view.y}) scale(${k})`}>
        <rect className="map-paper" x={0} y={0} width={p.map.width} height={p.map.height} />
        {p.map.background ? (
          <image href={p.map.background} x={0} y={0} width={p.map.width} height={p.map.height} preserveAspectRatio="xMidYMid meet" />
        ) : (
          <rect x={0} y={0} width={p.map.width} height={p.map.height} fill="url(#map-dots)" pointerEvents="none" />
        )}

        {ordered.map((r) => (
          <polygon
            key={r.id}
            points={ptsAttr(r.points)}
            className={[
              "region",
              p.selectedIds.has(r.id) && "is-selected",
              p.preview && p.selectedIds.has(r.id) && "is-dividing",
              p.textures.has(r.id) && `region--${p.textures.get(r.id)}`,
            ].filter(Boolean).join(" ")}
            style={{ ["--region" as string]: r.color || "var(--ink-3)", cursor: p.tool === "select" && !p.editingShape && !spaceDown ? "move" : undefined }}
            onPointerDown={(e) => onPointerDown(e, r.id)}
            onPointerEnter={(e) => !gesture.current && p.tool === "select" && p.onHover({ regionId: r.id, x: e.clientX, y: e.clientY })}
            onPointerMove={(e) => !gesture.current && p.tool === "select" && p.onHover({ regionId: r.id, x: e.clientX, y: e.clientY })}
            onPointerLeave={() => p.onHover(null)}
          />
        ))}

        {/* Outlines of territories that contain other regions */}
        {outlines.map((o) => (
          <path key={`o${o.id}`} d={o.d} className={`region-outline ${p.selectedIds.has(o.id) ? "is-selected" : ""}`} />
        ))}

        {p.preview?.outline && <polygon points={ptsAttr(p.preview.outline)} className="region-preview region-preview--outline" />}
        {p.preview?.cells.map((c, i) => (
          <polygon key={`pv${i}`} points={ptsAttr(c)} className="region-preview" style={{ ["--region" as string]: p.preview!.colors[i] }} />
        ))}

        {/* Labels */}
        {/* Rivers and roads */}
        {lines.map((r) => (
          <g key={r.id} className={`feature-line ${p.selectedIds.has(r.id) ? "is-selected" : ""}`} style={{ ["--line" as string]: r.color || "var(--ink-2)" }}>
            <path d={smoothPath(r.points)} className="feature-line__hit" {...regionEvents(r)} />
            <path d={smoothPath(r.points)} className="feature-line__stroke" />
          </g>
        ))}

        {!p.preview && shown.filter((r) => r.shape === RegionShape.Area && !p.containerParts.has(r.id) && r.points.length >= 3).map((r) => {
          // A territory's label avoids its forests and lakes
          const holes = p.textures.has(r.id) ? [] : shown
            .filter((f) => p.textures.has(f.id) && f.points.length >= 3 && pointInPolygon(labelPoint(f.points), r.points))
            .map((f) => f.points);
          const at = r.labelAt ?? labelPoint(r.points, holes);
          const fs = Math.max(10, Math.min(56, Math.sqrt(area(r.points)) / 7));
          // The selected area's name can be dragged elsewhere
          const movable = p.tool === "select" && !p.editingShape && p.selectedIds.size === 1 && p.selectedIds.has(r.id);
          return (
            <AreaLabel key={`l${r.id}`} at={at} natural={p.textures.has(r.id)} fontSize={p.textures.has(r.id) ? Math.min(fs, 22) : fs}
              name={p.names.get(r.entityId) || "—"} onPointerDown={movable ? (e) => onLabelDown(e, r.id, at) : undefined} />
          );
        })}

        {/* River and road labels */}
        {!p.preview && lines.map((r) => {
          const [x, y] = anchorOf("line", r.points);
          return (
            <g key={`ll${r.id}`} transform={`translate(${x} ${y}) scale(${inv})`} pointerEvents="none">
              <text className="feature-label feature-label--line" textAnchor="middle" y={-10}>{p.names.get(r.entityId) || ""}</text>
            </g>
          );
        })}

        {/* Free texts */}
        {shown.filter((r) => r.shape === RegionShape.Text && r.points.length).map((r) => (
          <MapText
            key={r.id}
            region={r}
            selected={p.selectedIds.has(r.id)}
            movable={p.tool === "select" && !spaceDown}
            onPointerDown={(e) => onPointerDown(e, r.id)}
          />
        ))}

        {/* Point places: marker with icon, at constant size */}
        {points.map((r) => {
          const [x, y] = r.points[0];
          const Icon = p.icons.get(r.entityId);
          return (
            <g key={r.id} transform={`translate(${x} ${y}) scale(${inv})`}
              className={`marker ${p.selectedIds.has(r.id) ? "is-selected" : ""}`} {...regionEvents(r)}>
              <circle r={14} className="marker__dot" />
              {Icon && <Icon x={-8} y={-8} width={16} height={16} className="marker__icon" />}
              {!p.preview && <text x={20} y={5} className="feature-label">{p.names.get(r.entityId) || ""}</text>}
            </g>
          );
        })}

        {/* Box to move / scale / rotate */}
        {hasSelection && anySelected && p.tool === "select" && !p.editingShape && !p.preview && (() => {
          const b = groupBox(shown);
          const cx = (b.minX + b.maxX) / 2;
          const hs = 9 / k;
          // A single point: nothing to scale or rotate (it moves by dragging the marker)
          if ((b.maxX - b.minX) * k < 2 && (b.maxY - b.minY) * k < 2) return null;
          return (
            <g className="transform-box">
              <rect x={b.minX} y={b.minY} width={b.maxX - b.minX} height={b.maxY - b.minY} className="transform-frame" />
              <line x1={cx} y1={b.minY} x2={cx} y2={b.minY - 26 / k} className="transform-frame" />
              <circle cx={cx} cy={b.minY - 26 / k} r={6 / k} className="transform-rotate" onPointerDown={onRotateDown} />
              {HANDLES.map((h) => {
                const [x, y] = handlePos(h, b);
                return (
                  <rect key={h} x={x - hs / 2} y={y - hs / 2} width={hs} height={hs} className="transform-handle"
                    style={{ cursor: HANDLE_CURSOR[h] }} onPointerDown={(e) => onHandleDown(e, h)} />
                );
              })}
            </g>
          );
        })()}

        {/* Vertices of the selected region ("edit shape" mode) */}
        {selected && !isContainer(selected.id) && p.tool === "select" && p.editingShape && !p.preview && selected.points.map((pt, i) => (
          <circle
            key={`v${i}`}
            cx={pt[0]}
            cy={pt[1]}
            r={(selected.points.length > 150 ? 3.5 : 5.5) / k}
            className="vertex"
            onPointerDown={(e) => onVertexDown(e, pt)}
            onContextMenu={(e) => onVertexContext(e, pt)}
          />
        ))}

        {/* Drawing in progress */}
        {p.tool === "draw" && drawPts.length > 0 && (
          <g className="drawing" pointerEvents="none">
            <polyline points={ptsAttr(cursor ? [...drawPts, cursor] : drawPts)} />
            {drawPts.map((pt, i) => <circle key={i} cx={pt[0]} cy={pt[1]} r={(i === 0 ? 7 : 4.5) / k} className={i === 0 ? "is-first" : ""} />)}
          </g>
        )}
        {stroke.length > 1 && <polyline points={ptsAttr(stroke)} className={p.tool === "line" ? "stroke stroke--line" : "stroke"} pointerEvents="none" />}
        {marquee && (
          <rect
            className="marquee"
            x={Math.min(marquee.a[0], marquee.b[0])} y={Math.min(marquee.a[1], marquee.b[1])}
            width={Math.abs(marquee.b[0] - marquee.a[0])} height={Math.abs(marquee.b[1] - marquee.a[1])}
          />
        )}
        {/* Ghost of what is about to be placed */}
        {/* Text to place: shown exactly as it will look, centered where you click */}
        {p.ghost?.shape === "text" && cursor && p.tool === "text" && (
          <g className="ghost ghost--text" pointerEvents="none">
            <g transform={`translate(${cursor[0]} ${cursor[1]})`} className="map-text map-text--classic">
              <text className="map-text__label" fontSize={p.ghost.size ?? 32} textAnchor="middle" dy="0.35em">{p.ghost.label}</text>
            </g>
            <g transform={`translate(${cursor[0]} ${cursor[1]}) scale(${inv})`}>
              <GhostLabel center x={0} y={(p.ghost.size ?? 32) * k * 0.5 + 10} label={p.ghost.label} hint={p.ghost.hint} />
            </g>
          </g>
        )}
        {p.ghost && p.ghost.shape !== "text" && cursor && (p.tool === "place" || p.tool === "line" || p.tool === "pencil") && !gesture.current && (
          <g transform={`translate(${cursor[0]} ${cursor[1]}) scale(${inv})`} className="ghost" pointerEvents="none">
            {p.ghost.shape === "point" ? (
              <>
                <circle r={14} className="marker__dot" />
                <p.ghost.icon x={-8} y={-8} width={16} height={16} className="marker__icon" />
              </>
            ) : (
              <p.ghost.icon x={8} y={8} width={16} height={16} className="marker__icon" />
            )}
            <GhostLabel x={p.ghost.shape === "point" ? 22 : 30} y={p.ghost.shape === "point" ? -11 : 4} label={p.ghost.label} hint={p.ghost.hint} />
          </g>
        )}
        {p.tool === "draw" && cursor && <circle cx={cursor[0]} cy={cursor[1]} r={3.5 / k} className="draw-cursor" pointerEvents="none" />}
      </g>
    </svg>
  );
});
