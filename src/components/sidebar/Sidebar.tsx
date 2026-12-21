import { useMemo } from "react";
import { DndContext, DragOverlay, pointerWithin } from "@dnd-kit/core";
import { FolderPlus, LogOut, PanelLeftClose, Trash2, X } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { DocKind } from "../../model/documents";
import { IconButton, Menu } from "../../ui";
import { LangSelect } from "../app/LangSelect";
import { ModeToggle } from "../app/ModeToggle";
import { DailyGoalBar } from "../home/WritingGoal";
import { useGoHome } from "../../hooks/useGoHome";
import { useSidebar } from "../../hooks/useSidebar";
import { sidebarDocs, sidebarEntities } from "./selectors";
import { useSidebarState } from "./useSidebarState";
import { useRowActions } from "./useRowActions";
import { useSidebarDnd } from "./useSidebarDnd";
import { useSidebarTree } from "./useSidebarTree";
import { DragChip, NavRows, SaveIndicator, SidebarSearch } from "./SidebarParts";
import { AddEntryMenu, BulkDeleteDialog, FolderDeleteDialog, RowDeleteDialog } from "./SidebarDialogs";

export function Sidebar() {
  const t = useT();
  const project = useApp((s) => s.project)!;
  const entities = useApp(sidebarEntities);
  const docs = useApp(sidebarDocs);
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const goHome = useGoHome();
  const closeProject = useApp((s) => s.closeProject);
  const maps = useApp((s) => s.maps);
  const folders = useApp((s) => s.folders);
  const collapse = useSidebar((s) => s.toggle);

  const data = { entities, docs, maps, folders };
  const notes = useMemo(() => docs.filter((d) => d.kind === DocKind.Note), [docs]);
  const ui = useSidebarState();
  const { multi, setMulti, menu, addMenu, confirmBulk, confirmFolder, confirmDelete } = ui;
  const ops = useRowActions(ui, data, selection);
  const dnd = useSidebarDnd(ui, data, ops);
  const tree = useSidebarTree(ui, data, notes, ops, dnd.drop);

  return (
    <aside className="sidebar">
      <div className="side-head">
        <button className="side-title" onClick={goHome} aria-label={t.sidebar.overview}>
          {project.title || t.sidebar.untitledProject}
        </button>
        <IconButton className="side-collapse" label={t.sidebar.hideSidebar} tooltipSide="bottom" icon={<PanelLeftClose size={16} />} onClick={collapse} />
      </div>

      <SidebarSearch placeholder={t.sidebar.search} onQuery={ui.setQuery} />

      <div className="side-scroll">
        <NavRows selection={selection} select={select} />

        <DndContext sensors={dnd.sensors} collisionDetection={pointerWithin} onDragStart={dnd.onDragStart} onDragMove={dnd.onDragMove} onDragEnd={dnd.onDragEnd} onDragCancel={dnd.onDragCancel}>
          {/* ---------- Writing: manuscript and notes ---------- */}
          {tree.writing()}

          {/* ---------- World: entries (only the types that have something) ---------- */}
          {tree.world()}

          {/* ---------- Maps ---------- */}
          {tree.maps()}

          <DragOverlay dropAnimation={null}>
            {dnd.dragging && <DragChip dragging={dnd.dragging} multi={multi} />}
          </DragOverlay>
        </DndContext>
      </div>

      {multi.size > 1 && (
        <div className="multi-bar">
          <span>{t.actions.selected(multi.size)}</span>
          {ops.folderEntries([...multi]).length > 0 && (
            <IconButton label={t.folders.group} icon={<FolderPlus size={15} />} onClick={() => ops.groupInNewFolder([...multi])} />
          )}
          <IconButton label={t.actions.deleteMany(multi.size)} tone="danger" icon={<Trash2 size={15} />} onClick={() => ui.setConfirmBulk(true)} />
          <IconButton label={t.actions.clearSelection} icon={<X size={15} />} onClick={() => setMulti(new Set())} />
        </div>
      )}

      <DailyGoalBar />
      <footer className="side-footer">
        <SaveIndicator />
        <div className="side-footer-actions">
          <LangSelect />
          <ModeToggle />
          <IconButton label={t.sidebar.closeProject} icon={<LogOut size={15} />} onClick={() => void closeProject()} />
        </div>
      </footer>

      {menu && <Menu at={menu.at} items={ops.menuFor(menu.key)} onClose={() => ui.setMenu(null)} ariaLabel={t.sidebar.more} />}
      {addMenu && <AddEntryMenu at={addMenu} onClose={() => ui.setAddMenu(null)} />}
      {confirmBulk && (
        <BulkDeleteDialog
          keys={[...multi]}
          entities={entities}
          onCancel={() => ui.setConfirmBulk(false)}
          onConfirm={() => { ui.setConfirmBulk(false); setMulti(new Set()); }}
        />
      )}
      {confirmFolder && <FolderDeleteDialog folderId={confirmFolder} data={data} onClose={() => ui.setConfirmFolder(null)} />}
      {confirmDelete && <RowDeleteDialog rowKey={confirmDelete} data={data} onClose={() => ui.setConfirmDelete(null)} />}
    </aside>
  );
}
