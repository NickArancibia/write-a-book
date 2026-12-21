import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import { RegionShape, type Region } from "../model/types";
import { transformRegions, translate } from "./geometry";
import type { CanvasHandle, Tool } from "./MapCanvas";
import type { Dividing, Generating } from "./types";

type Setter<T> = Dispatch<SetStateAction<T>>;

/** Keyboard shortcuts of the map editor (tools, undo/redo, zoom, nudging and deleting the selection). */
export function useMapShortcuts(s: {
  canvas: RefObject<CanvasHandle | null>;
  regions: Region[];
  commit: (next: Region[]) => void;
  undo: () => void;
  redo: () => void;
  tool: Tool;
  setTool: Setter<Tool>;
  selectedIds: Set<string>;
  setSelectedIds: Setter<Set<string>>;
  groupIds: Set<string>;
  dividing: Dividing | null;
  setDividing: Setter<Dividing | null>;
  setGenerating: Setter<Generating | null>;
  editingShape: boolean;
  setEditingShape: Setter<boolean>;
  paletteOpen: boolean;
  setPaletteOpen: Setter<boolean>;
  setConfirmRemove: Setter<boolean>;
}) {
  const {
    canvas, regions, commit, undo, redo, tool, setTool, selectedIds, setSelectedIds, groupIds,
    dividing, setDividing, setGenerating, editingShape, setEditingShape, paletteOpen, setPaletteOpen, setConfirmRemove,
  } = s;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input:not([type=checkbox]), textarea, [contenteditable=true], [role=dialog], [role=menu]")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (mod && e.key.toLowerCase() !== "a") return;
      if (e.key === "r" || e.key === "R") setTool("draw");
      if (e.key === "l" || e.key === "L") setTool("pencil");
      if (e.key === "p" || e.key === "P") setPaletteOpen(true);
      if (e.key === "Escape" && paletteOpen) setPaletteOpen(false);
      if (e.key === "v" || e.key === "V") setTool("select");
      if (e.key === "h" || e.key === "H") setTool("hand");
      if (e.key === "t" || e.key === "T") { setTool("text"); setSelectedIds(new Set()); setGenerating(null); }
      if (tool === "text" && e.key === "Escape") setTool("select");
      if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); setTool("select"); setSelectedIds(new Set(regions.map((r) => r.id))); return; }
      if (e.key === "0") canvas.current?.fit();
      if (e.key === "+" || e.key === "=") canvas.current?.zoomBy(1.25);
      if (e.key === "-") canvas.current?.zoomBy(0.8);
      if (tool === "select" && e.key === "Escape") {
        if (dividing) setDividing(null);
        else if (editingShape) setEditingShape(false);
        else setSelectedIds(new Set());
      }
      // Arrows: nudge the selection (Shift = farther)
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (tool === "select" && selectedIds.size && !editingShape && arrows[e.key]) {
        e.preventDefault();
        const step = e.shiftKey ? 20 : 3;
        commit(transformRegions(regions, groupIds, translate(arrows[e.key][0] * step, arrows[e.key][1] * step)));
      }
      if (tool === "select" && e.key === "Delete" && selectedIds.size) {
        // Texts only: deleted without asking (can be undone)
        const sel = regions.filter((r) => selectedIds.has(r.id));
        if (sel.every((r) => r.shape === RegionShape.Text)) { commit(regions.filter((r) => !selectedIds.has(r.id))); setSelectedIds(new Set()); }
        else setConfirmRemove(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // The setters and the canvas ref are stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undo, redo, tool, selectedIds, dividing, editingShape, commit, regions, groupIds, paletteOpen]);
}
