import { startTransition, useState, type ReactNode } from "react";
import { useDroppable } from "@dnd-kit/core";
import { CircleDot, Folder, FolderInput, GitCommitVertical, House, Map as MapIcon, Network } from "lucide-react";
import type { useApp } from "../../store";
import { ENTITY_TYPES, EntityType } from "../../model/entities";
import type { DocKind } from "../../model/documents";
import { useT } from "../../i18n";
import { useGoHome } from "../../hooks/useGoHome";
import { usePendingEntries } from "../../hooks/usePendingEntries";
import { SearchField } from "../../ui";
import { rowKey, type RowKey } from "../../model/rowKeys";
import { DOC_ICONS } from "../docKinds";
import { SaveStatusText } from "./SaveStatus";
import { headKey } from "./useSidebarDnd";
import type { RowData } from "./TreeRow";

type AppState = ReturnType<typeof useApp.getState>;

/** Number of pending items: separate, so recounting them doesn't redraw the whole sidebar. */
function PendingCount() {
  const n = usePendingEntries().length;
  return n > 0 ? <span className="nav-count">{n}</span> : null;
}

/**
 * Sidebar search box: the typed letter appears instantly and the filtering (which redraws the whole sidebar)
 * runs as a transition, which React can interrupt if you keep typing.
 */
export function SidebarSearch({ placeholder, onQuery }: { placeholder: string; onQuery: (q: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <SearchField
      className="side-search"
      placeholder={placeholder}
      value={value}
      onChange={(e) => { const v = e.target.value; setValue(v); startTransition(() => onQuery(v)); }}
    />
  );
}

/** Group title as a drop zone: dropping here takes items out of their folder. */
export function GroupDrop({ group, active, children }: { group: string; active: boolean; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: headKey(group), data: { kind: "head", group } });
  return <div ref={setNodeRef} className={active ? "side-group-drop is-over" : "side-group-drop"}>{children}</div>;
}

/** Save status: its own component so it doesn't redraw the whole sidebar */
export function SaveIndicator() {
  return <SaveStatusText />;
}

/** Fixed rows at the top: Home, pending items, people and timeline. */
export function NavRows({ selection, select }: { selection: AppState["selection"]; select: AppState["select"] }) {
  const t = useT();
  const goHome = useGoHome();
  return (
    <>
      <div className={`tree-row nav-row ${selection === null ? "selected" : ""}`}>
        <button className="tree-item" onClick={goHome}>
          <span className="tree-icon"><House size={14} /></span>
          <span className="tree-label">{t.sidebar.home}</span>
        </button>
      </div>
      <div className={`tree-row nav-row ${selection?.kind === "pending" ? "selected" : ""}`}>
        <button className="tree-item" onClick={() => select({ kind: "pending" })}>
          <span className="tree-icon"><CircleDot size={14} /></span>
          <span className="tree-label">{t.pend.title}</span>
          <PendingCount />
        </button>
      </div>
      <div className={`tree-row nav-row ${selection?.kind === "relations" ? "selected" : ""}`}>
        <button className="tree-item" onClick={() => select({ kind: "relations" })}>
          <span className="tree-icon"><Network size={14} /></span>
          <span className="tree-label">{t.people.title}</span>
        </button>
      </div>
      <div className={`tree-row nav-row ${selection?.kind === "timeline" ? "selected" : ""}`}>
        <button className="tree-item" onClick={() => select({ kind: "timeline" })}>
          <span className="tree-icon"><GitCommitVertical size={14} /></span>
          <span className="tree-label">{t.timeline.title}</span>
        </button>
      </div>
    </>
  );
}

/** What follows the pointer while dragging: the row (icon and name), or "N items" when moving a selection. */
export function DragChip({ dragging, multi }: { dragging: RowData; multi: Set<RowKey> }) {
  const t = useT();
  return (
    <div className="drag-chip">
      {dragging.kind !== "folder" && multi.size > 1 && multi.has(rowKey(dragging.kind, dragging.id)) ? (
        <><FolderInput size={14} /><span>{t.folders.dragMany(multi.size)}</span></>
      ) : dragging.kind === "folder" ? (
        <><Folder size={14} /><span>{dragging.label || t.common.untitled}</span></>
      ) : (<>
      {dragging.kind === "map" ? <MapIcon size={14} /> : dragging.kind === "doc" ? (() => { const D = DOC_ICONS[dragging.group.replace("doc-", "") as DocKind]; return <D size={14} />; })() : (() => { const I = ENTITY_TYPES[dragging.group as EntityType].icon; return <I size={14} />; })()}
      <span>{dragging.label || t.common.unnamed}</span>
      </>)}
    </div>
  );
}
