import type { ReactNode } from "react";
import { ChevronDown, File, Folder, FolderOpen, Map as MapIcon, Plus, StickyNote } from "lucide-react";
import { useApp } from "../../store";
import { ENTITY_ORDER, ENTITY_TYPES, EntityType } from "../../model/entities";
import { useLocale, useT } from "../../i18n";
import { bySortThenName } from "../../model/ordering";
import { entityIcon } from "../../map/kinds";
import { FolderScope, type DocMeta, type Entity, type MapMeta } from "../../model/types";
import { ChapterType, DocKind } from "../../model/documents";
import { IconButton } from "../../ui";
import { rowKey, type RowKey } from "../../model/rowKeys";
import { DOC_ICONS } from "../docKinds";
import { TreeRow, type RowData } from "./TreeRow";
import { GroupDrop } from "./SidebarParts";
import { headKey, type SidebarDrop } from "./useSidebarDnd";
import type { SidebarData, SidebarState } from "./useSidebarState";
import type { RowActions } from "./useRowActions";

/**
 * Renderers of the sidebar sections (writing, world, maps): plain functions called from the sidebar's render,
 * so the rows are pushed to `visibleOrder` in the order they're shown.
 */
export function useSidebarTree(ui: SidebarState, data: SidebarData, notes: DocMeta[], ops: RowActions, drop: SidebarDrop | null) {
  const t = useT();
  const locale = useLocale();
  const createEntity = useApp((s) => s.createEntity);
  const createDoc = useApp((s) => s.createDoc);
  const createMap = useApp((s) => s.createMap);
  const { entities, docs, maps, folders } = data;
  const { multi, menu, renaming, collapsedGroups, collapsedNodes, toggleGroup, toggleNode, visibleOrder } = ui;
  const { isSel, clickRow, commitRename } = ops;

  const q = ui.query.trim().toLocaleLowerCase(locale);

  const row = (data: RowData, icon: ReactNode, depth: number, extra: Partial<Parameters<typeof TreeRow>[0]> = {}) => {
    const key = rowKey(data.kind, data.id);
    return (
      <TreeRow
        key={key}
        data={data}
        icon={icon}
        depth={depth}
        selected={isSel(data.kind, data.id) && multi.size < 2}
        multi={multi.has(key) && multi.size > 1}
        onSelect={(e) => clickRow(key, e)}
        onMenu={(at) => ui.setMenu({ key, at })}
        menuOpen={menu?.key === key}
        renaming={renaming === key}
        onRename={(v) => commitRename(key, v)}
        onRequestRename={() => ui.setRenaming(key)}
        onRequestDelete={() => (data.kind === "folder" ? ui.setConfirmFolder(data.id) : multi.size > 1 && multi.has(key) ? ui.setConfirmBulk(true) : ui.setConfirmDelete(key))}
        drop={drop?.key === key ? drop.mark : null}
        dragDisabled={!!q}
        {...extra}
      />
    );
  };

  /** The group's folders (first) and then the loose items. */
  const renderFoldered = (
    scope: FolderScope, group: RowData["group"],
    items: { key: RowKey; folderId: string | null; render: (depth: number) => ReactNode }[],
  ): ReactNode => {
    const fs = folders.filter((f) => f.scope === scope).sort((a, b) => a.sort - b.sort);
    const ids = new Set(fs.map((f) => f.id));
    return (
      <>
        {fs.map((f) => {
          const inside = items.filter((i) => i.folderId === f.id);
          const open = !collapsedNodes.has(f.id);
          return row(
            { kind: "folder", id: f.id, group, nestable: true, label: f.name },
            open ? <FolderOpen size={14} /> : <Folder size={14} />,
            0,
            {
              expanded: open,
              hasChildren: true,
              count: inside.length,
              onToggle: () => toggleNode(f.id),
              children: open ? (
                <ul>{inside.length ? inside.map((i) => i.render(1)) : <li className="empty-hint empty-hint--folder">{t.folders.empty}</li>}</ul>
              ) : undefined,
            },
          );
        })}
        {items.filter((i) => !i.folderId || !ids.has(i.folderId)).map((i) => i.render(0))}
      </>
    );
  };

  const renderEntity = (e: Entity, all: Entity[], depth: number): ReactNode => {
    visibleOrder.current.push(rowKey("entity", e.id)); // before its children
    const def = ENTITY_TYPES[e.type];
    const Icon = entityIcon(e);
    const children = q ? [] : all.filter((c) => c.parentId === e.id).sort(bySortThenName);
    const expanded = !collapsedNodes.has(e.id);
    return row(
      { kind: "entity", id: e.id, group: e.type, nestable: def.nestable, label: e.name },
      <Icon size={14} />,
      depth,
      {
        expanded: def.nestable && !q ? expanded : undefined,
        hasChildren: children.length > 0,
        onToggle: () => toggleNode(e.id),
        children: children.length > 0 && expanded ? <ul>{children.map((c) => renderEntity(c, all, depth + 1))}</ul> : undefined,
      },
    );
  };

  const sectionOpen = (key: string) => !!q || !collapsedGroups[`sec:${key}`];
  const sectionHead = (key: string, label: string, addLabel?: string, onAdd?: (at: { x: number; y: number }) => void) => (
    <div className="side-section-head">
      <button className={`side-section-toggle ${sectionOpen(key) ? "" : "is-collapsed"}`} onClick={() => toggleGroup(`sec:${key}`)}>
        <span>{label}</span>
        <ChevronDown size={12} />
      </button>
      {onAdd && addLabel && (
        <IconButton label={addLabel} icon={<Plus size={15} />} onClick={(e) => {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          onAdd({ x: r.left, y: r.bottom + 4 });
        }} />
      )}
    </div>
  );

  const groupHead = (key: string, label: string, count: number, open: boolean, addLabel: string, onAdd: () => void, dropGroup?: string) => {
    const head = (
    <div className="side-group-head">
      <button className={`side-group-toggle ${open ? "" : "is-collapsed"}`} onClick={() => toggleGroup(key)}>
        <span>{label}</span>
        <span className="count">{count}</span>
        <ChevronDown size={12} />
      </button>
      <IconButton label={addLabel} icon={<Plus size={15} />} onClick={onAdd} />
    </div>
    );
    return dropGroup ? <GroupDrop group={dropGroup} active={drop?.key === headKey(dropGroup)}>{head}</GroupDrop> : head;
  };

  const renderGroup = (type: EntityType) => {
    const text = t.types[type];
    const all = entities.filter((e) => e.type === type);
    const matches = q ? all.filter((e) => e.name.toLocaleLowerCase(locale).includes(q)) : all;
    // Types without entries aren't shown (they're created from the + of "Mundo" (World))
    if (matches.length === 0) return null;
    const ids = new Set(all.map((e) => e.id));
    const roots = q ? matches : all.filter((e) => !e.parentId || !ids.has(e.parentId));
    const key = `type:${type}`;
    const open = q ? true : !collapsedGroups[key];
    return (
      <section key={type} className="side-group">
        {groupHead(key, text.plural, all.length, open, text.create, () => createEntity(type), type)}
        {open && (
          <ul className="tree">
            {q
              ? roots.sort(bySortThenName).map((e) => renderEntity(e, all, 0))
              : renderFoldered(FolderScope.entity(type), type, roots.sort(bySortThenName).map((e) => ({
                  key: rowKey("entity", e.id), folderId: e.folderId ?? null, render: (depth: number) => renderEntity(e, all, depth),
                })))}
            {all.length === 0 && <li className="empty-hint">{t.sidebar.emptyGroup}</li>}
          </ul>
        )}
      </section>
    );
  };

  const noteRow = (d: DocMeta, depth: number) =>
    visibleOrder.current.push(rowKey("doc", d.id)) && row({ kind: "doc", id: d.id, group: "note", nestable: false, label: d.title }, <StickyNote size={14} />, depth);
  const mapRow = (m: MapMeta, depth: number) =>
    visibleOrder.current.push(rowKey("map", m.id)) && row({ kind: "map", id: m.id, group: "map", nestable: false, label: m.name }, <MapIcon size={14} />, depth);

  /* ---------- Manuscript: book → chapter → scene ---------- */
  const renderDoc = (d: DocMeta, depth: number): ReactNode => {
    const kind = d.kind as typeof DocKind.Book | typeof DocKind.Chapter;
    const free = kind === DocKind.Chapter && d.chapterType === ChapterType.FreePage;
    const Icon = free ? File : DOC_ICONS[kind];
    const children = q ? [] : docs.filter((c) => c.parentId === d.id && c.kind !== DocKind.Note);
    const expanded = !collapsedNodes.has(d.id);
    visibleOrder.current.push(rowKey("doc", d.id));
    return row(
      { kind: "doc", id: d.id, group: `doc-${kind}`, nestable: false, label: d.title, unnamed: free ? t.manuscript.freePage : undefined },
      <Icon size={14} />,
      depth,
      {
        expanded: kind === DocKind.Chapter ? undefined : expanded,
        hasChildren: children.length > 0,
        onToggle: () => toggleNode(d.id),
        children: children.length > 0 && expanded ? <ul>{children.map((c) => renderDoc(c, depth + 1))}</ul> : undefined,
      },
    );
  };

  /* ---------- Sections ---------- */

  /** Writing: manuscript and notes */
  const writing = () => {
    const books = docs.filter((d) => d.kind === DocKind.Book);
    const manuscriptMatches = q ? docs.filter((d) => d.kind !== DocKind.Note && d.title.toLocaleLowerCase(locale).includes(q)) : [];
    const manuscriptOpen = !!q || !collapsedGroups.manuscript;
    const notesOpen = !!q || !collapsedGroups.notes;
    const visibleNotes = (q ? notes.filter((d) => d.title.toLocaleLowerCase(locale).includes(q)) : notes).slice().sort((a, b) => a.sort - b.sort);
    return (
      <>
        {sectionHead("writing", t.sidebar.writing)}
        {sectionOpen("writing") && (
          <>
            <section className="side-group">
              {groupHead("manuscript", t.manuscript.title, books.length, manuscriptOpen, t.manuscript.newBook, () => void createDoc(DocKind.Book, ""))}
              {manuscriptOpen && (
                <ul className="tree">
                  {q ? manuscriptMatches.map((d) => renderDoc(d, 0)) : books.map((b) => renderDoc(b, 0))}
                  {!q && books.length === 0 && <li className="empty-hint">{t.manuscript.hint}</li>}
                </ul>
              )}
            </section>
            <section className="side-group">
              {groupHead("notes", t.sidebar.notes, notes.length, notesOpen, t.sidebar.newNote, () => createDoc(DocKind.Note, ""), "note")}
              {notesOpen && (
                <ul className="tree">
                  {q
                    ? visibleNotes.map((d) => noteRow(d, 0))
                    : renderFoldered(FolderScope.Note, "note", visibleNotes.map((d) => ({ key: rowKey("doc", d.id), folderId: d.folderId ?? null, render: (depth: number) => noteRow(d, depth) })))}
                  {!q && notes.length === 0 && <li className="empty-hint">{t.sidebar.notesHint}</li>}
                </ul>
              )}
            </section>
          </>
        )}
      </>
    );
  };

  /** World: entries (only the types that have something) */
  const world = () => (
    <>
      {sectionHead("world", t.sidebar.world, t.sidebar.newEntry, (at) => ui.setAddMenu(at))}
      {sectionOpen("world") && (
        <>
          {ENTITY_ORDER.map(renderGroup)}
          {!q && entities.length === 0 && <p className="empty-hint empty-hint--section">{t.sidebar.worldHint}</p>}
        </>
      )}
    </>
  );

  /** Maps */
  const mapsSection = () => {
    const visibleMaps = (q ? maps.filter((m) => m.name.toLocaleLowerCase(locale).includes(q)) : maps).slice().sort((a, b) => a.sort - b.sort);
    return (
      <>
        <GroupDrop group="map" active={drop?.key === headKey("map")}>
          {sectionHead("maps", t.map.maps, t.map.newMap, () => void createMap())}
        </GroupDrop>
        {sectionOpen("maps") && (
          <ul className="tree side-section-list">
            {q
              ? visibleMaps.map((m) => mapRow(m, 0))
              : renderFoldered(FolderScope.Map, "map", visibleMaps.map((m) => ({ key: rowKey("map", m.id), folderId: m.folderId ?? null, render: (depth: number) => mapRow(m, depth) })))}
            {!q && maps.length === 0 && <li className="empty-hint">{t.map.mapsHint}</li>}
          </ul>
        )}
      </>
    );
  };

  return { writing, world, maps: mapsSection };
}
