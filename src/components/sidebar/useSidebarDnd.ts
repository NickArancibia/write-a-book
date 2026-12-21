import { useState } from "react";
import type { DragEndEvent, DragMoveEvent, DragStartEvent } from "@dnd-kit/core";
import { useApp } from "../../store";
import { EntityType } from "../../model/entities";
import { isSelfOrDescendant } from "../../model/ordering";
import { FolderScope } from "../../model/types";
import { parseRowKey, rowKey, type RowKey } from "../../model/rowKeys";
import { dropPosition, usePointerSensors } from "../../lib/dnd";
import type { DropMark, RowData } from "./TreeRow";
import type { SidebarData, SidebarState } from "./useSidebarState";
import type { RowActions } from "./useRowActions";

/** Groups that support folders: notes, maps and each entry type. */
const scopeOfGroup = (group: string): FolderScope | null =>
  group === FolderScope.Note || group === FolderScope.Map ? group : group.startsWith("doc-") ? null : FolderScope.entity(group as EntityType);

/** Drop id of a group title (dropping there takes items out of their folder). */
export const headKey = (group: string) => `head:${group}`;
const isHeadKey = (key: string) => key.startsWith("head:");

export type SidebarDrop = { key: RowKey; mark: Exclude<DropMark, null> };

/** Drag and drop of the sidebar rows: reorder, nest entries, move into and out of folders (several at once if selected). */
export function useSidebarDnd(ui: SidebarState, data: SidebarData, ops: RowActions) {
  const moveEntity = useApp((s) => s.moveEntity);
  const moveDoc = useApp((s) => s.moveDoc);
  const moveMap = useApp((s) => s.moveMap);
  const moveFolder = useApp((s) => s.moveFolder);
  const relocate = useApp((s) => s.relocate);
  const [dragging, setDragging] = useState<RowData | null>(null);
  const [drop, setDrop] = useState<SidebarDrop | null>(null);
  const sensors = usePointerSensors();
  const { entities } = data;
  const { multi, setMulti } = ui;
  const { findEntity, scopeOfKey, folderOfKey, inVisibleOrder } = ops;

  const onDragStart = (ev: DragStartEvent) => {
    setDragging(ev.active.data.current as RowData);
    ui.setMenu(null);
  };

  const onDragMove = (ev: DragMoveEvent) => {
    const a = ev.active.data.current as RowData | undefined;
    const o = ev.over?.data.current as (RowData | { kind: "head"; group: string }) | undefined;
    if (!a || !o || !ev.over) return setDrop(null);
    // Over the group title: take out of the folder (at the end of the loose items)
    if (o.kind === "head") {
      return setDrop(a.kind !== "folder" && o.group === a.group && scopeOfGroup(a.group) ? { key: headKey(o.group), mark: "inside" } : null);
    }
    if (a.group !== o.group || a.id === o.id) return setDrop(null);
    if (a.kind === "folder" || o.kind === "folder") {
      // Folders: reordered among themselves; an item dropped on a folder goes into it
      if (a.kind === "folder" && o.kind !== "folder") return setDrop(null);
      if (a.kind !== "folder") return setDrop({ key: String(ev.over.id), mark: "inside" });
      return setDrop({ key: String(ev.over.id), mark: dropPosition(ev, ev.over.rect) });
    }
    if (a.kind === "entity" && isSelfOrDescendant(entities, a.id, o.id)) return setDrop(null);
    setDrop({ key: String(ev.over.id), mark: dropPosition(ev, ev.over.rect, o.nestable) });
  };

  const onDragEnd = (ev: DragEndEvent) => {
    const a = ev.active.data.current as RowData | undefined;
    const target = drop;
    setDragging(null);
    setDrop(null);
    if (!a || !target) return;
    const activeKey = rowKey(a.kind, a.id);
    const { kind: targetKind, id: refId } = parseRowKey(target.key);
    if (a.kind === "folder") { if (target.mark !== "inside") moveFolder(a.id, refId, target.mark); return; }
    // If the dragged item is part of a selection, the whole selection (from the same group) moves
    const keys = multi.size > 1 && multi.has(activeKey)
      ? inVisibleOrder([...multi].filter((k) => scopeOfKey(k) && scopeOfKey(k) === scopeOfKey(activeKey)))
      : [activeKey];
    if (isHeadKey(target.key)) { relocate(keys, null); setMulti(new Set()); return; }
    if (targetKind === "folder") {
      ui.expand(refId);
      relocate(keys, refId);
      setMulti(new Set());
      return;
    }
    // Among top-level items of a group with folders: takes the folder of the reference item
    const ref = target.key;
    const refEntity = targetKind === "entity" ? findEntity(refId) : undefined;
    const refIsRoot = targetKind === "entity"
      ? !!refEntity && (!refEntity.parentId || findEntity(refEntity.parentId)?.type !== refEntity.type)
      : true;
    if (scopeOfGroup(a.group) && target.mark !== "inside" && refIsRoot) {
      relocate(keys, folderOfKey(ref), ref, target.mark);
      setMulti(new Set());
      return;
    }
    if (a.kind === "entity" && keys.length > 1) {
      // Several entries into another (or next to a nested one): one after the other
      let anchorId = refId, mark = target.mark;
      if (mark === "inside") ui.expand(refId);
      for (const k of keys) {
        const { id } = parseRowKey(k);
        if (isSelfOrDescendant(entities, id, refId)) continue;
        moveEntity(id, anchorId, mark);
        if (mark !== "inside") { anchorId = id; mark = "after"; }
      }
      setMulti(new Set());
      return;
    }
    if (a.kind === "entity") {
      if (target.mark === "inside") ui.expand(refId);
      moveEntity(a.id, refId, target.mark);
    } else if (a.kind === "map" && target.mark !== "inside") {
      moveMap(a.id, refId, target.mark);
    } else if (target.mark !== "inside") {
      moveDoc(a.id, refId, target.mark);
    }
  };

  const onDragCancel = () => { setDragging(null); setDrop(null); };

  return { sensors, dragging, drop, onDragStart, onDragMove, onDragEnd, onDragCancel };
}
