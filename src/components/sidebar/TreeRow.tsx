import { useEffect, useRef, type ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import type { EntityType } from "../../model/entities";
import { useT } from "../../i18n";
import { IconButton } from "../../ui";
import { rowKey, type RowKind } from "../../model/rowKeys";

export interface RowData {
  kind: RowKind;
  id: string;
  /** Entry type ("note" / "map" for notes and maps): can only be dropped among rows of the same group */
  group: EntityType | "note" | "map" | `doc-${string}`;
  nestable: boolean;
  label: string;
  /** Shown instead of an empty label (default: "Unnamed") */
  unnamed?: string;
}

export type DropMark = "before" | "after" | "inside" | null;

interface Props {
  data: RowData;
  icon: ReactNode;
  depth: number;
  selected: boolean;
  /** Marked within a multiple selection */
  multi: boolean;
  /** undefined = no space for an arrow; true/false = has children (expanded or not) */
  expanded?: boolean;
  hasChildren?: boolean;
  onToggle?: () => void;
  onSelect: (e: React.MouseEvent) => void;
  onMenu: (at: { x: number; y: number }) => void;
  menuOpen: boolean;
  renaming: boolean;
  onRename: (value: string | null) => void;
  onRequestRename: () => void;
  onRequestDelete: () => void;
  drop: DropMark;
  dragDisabled: boolean;
  /** Count to the right of the name (folders) */
  count?: number;
  children?: ReactNode;
}

/**
 * Indent (px from the row's edge): the expand arrow lines up under the group's name,
 * and the icon one step further in. That way an item never looks like it's "above" the group.
 */
const INDENT = 25;
const STEP = 16;

export function TreeRow(p: Props) {
  const t = useT();
  const key = rowKey(p.data.kind, p.data.id);
  const drag = useDraggable({ id: key, data: p.data, disabled: p.dragDisabled || p.renaming });
  const dropZone = useDroppable({ id: key, data: p.data });
  const mainBtn = useRef<HTMLButtonElement>(null);

  const setRef = (el: HTMLDivElement | null) => {
    drag.setNodeRef(el);
    dropZone.setNodeRef(el);
  };

  const openMenuFromKeyboard = () => {
    const r = mainBtn.current?.getBoundingClientRect();
    if (r) p.onMenu({ x: r.left + 24, y: r.bottom + 2 });
  };

  return (
    <li>
      <div
        ref={setRef}
        {...drag.listeners}
        className={[
          "tree-row",
          p.selected && "selected",
          p.multi && "multi",
          p.menuOpen && "menu-open",
          drag.isDragging && "is-dragging",
          p.drop && `drop-${p.drop}`,
        ].filter(Boolean).join(" ")}
        style={{ paddingLeft: INDENT + p.depth * STEP }}
        onContextMenu={(e) => { e.preventDefault(); p.onMenu({ x: e.clientX, y: e.clientY }); }}
      >
        {p.expanded !== undefined && p.hasChildren && (
          // The arrow goes in the left margin: that way all icons stay aligned
          <button
            type="button"
            className={`tree-chevron ${p.expanded ? "" : "is-collapsed"}`}
            style={{ left: INDENT - 19 + p.depth * STEP }}
            aria-label={p.expanded ? t.sidebar.collapse : t.sidebar.expand}
            onClick={p.onToggle}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <ChevronDown size={13} />
          </button>
        )}
        {p.renaming ? (
          <RenameInput initial={p.data.label} onDone={p.onRename} icon={p.icon} />
        ) : (
          <button
            ref={mainBtn}
            type="button"
            className="tree-item"
            onClick={p.onSelect}
            // Like a file in a folder window
            onDoubleClick={(e) => { e.preventDefault(); p.onRequestRename(); }}
            onKeyDown={(e) => {
              if (e.key === "F2") { e.preventDefault(); p.onRequestRename(); }
              else if (e.key === "Delete") { e.preventDefault(); p.onRequestDelete(); }
              else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); openMenuFromKeyboard(); }
            }}
          >
            <span className="tree-icon">{p.icon}</span>
            <span className={p.data.label ? "tree-label" : "tree-label unnamed"}>{p.data.label || p.data.unnamed || t.common.unnamed}</span>
            {p.count !== undefined && <span className="tree-count">{p.count}</span>}
          </button>
        )}
        {!p.renaming && (
          <IconButton
            className="tree-more"
            label={t.sidebar.more}
            icon={<MoreHorizontal size={15} />}
            onClick={(e) => {
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              p.onMenu({ x: r.left, y: r.bottom + 4 });
            }}
          />
        )}
      </div>
      {p.children}
    </li>
  );
}

function RenameInput({ initial, onDone, icon }: { initial: string; onDone: (v: string | null) => void; icon: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => { ref.current?.select(); }, []);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <span className="tree-rename">
      <span className="tree-icon">{icon}</span>
      <input
        ref={ref}
        defaultValue={initial}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); finish(e.currentTarget.value); }
          if (e.key === "Escape") { e.preventDefault(); finish(null); }
        }}
        onBlur={(e) => finish(e.currentTarget.value)}
        onPointerDown={(e) => e.stopPropagation()}
      />
    </span>
  );
}
