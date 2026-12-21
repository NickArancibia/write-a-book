import { useEffect, useRef, useState } from "react";
import type { DocMeta, Entity, Folder, MapMeta } from "../../model/types";
import type { RowKey } from "../../model/rowKeys";

/** What the sidebar lists (entries and documents through the `keepUnlessShown` selectors). */
export interface SidebarData {
  entities: Entity[];
  docs: DocMeta[];
  maps: MapMeta[];
  folders: Folder[];
}

/** Local state of the sidebar: search, collapsed groups and nodes, menus, renaming, confirmations and multiple selection. */
export function useSidebarState() {
  const [confirmFolder, setConfirmFolder] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ key: RowKey; at: { x: number; y: number } } | null>(null);
  const [renaming, setRenaming] = useState<RowKey | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<RowKey | null>(null);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  const [multi, setMulti] = useState<Set<RowKey>>(new Set());
  const anchor = useRef<RowKey | null>(null);
  /** Order of the visible rows (for Shift+click); rebuilt on every render */
  const visibleOrder = useRef<RowKey[]>([]);
  visibleOrder.current = [];

  // Esc clears the multiple selection
  useEffect(() => {
    if (multi.size < 2) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMulti(new Set()); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [multi.size]);

  const toggleGroup = (key: string) => setCollapsedGroups((c) => ({ ...c, [key]: !c[key] }));
  const toggleNode = (id: string) =>
    setCollapsedNodes((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const expand = (id: string) => setCollapsedNodes((s) => { const n = new Set(s); n.delete(id); return n; });

  return {
    query, setQuery,
    collapsedGroups, setCollapsedGroups, toggleGroup,
    collapsedNodes, toggleNode, expand,
    menu, setMenu,
    renaming, setRenaming,
    confirmDelete, setConfirmDelete,
    confirmBulk, setConfirmBulk,
    confirmFolder, setConfirmFolder,
    addMenu, setAddMenu,
    multi, setMulti,
    anchor, visibleOrder,
  };
}

export type SidebarState = ReturnType<typeof useSidebarState>;
