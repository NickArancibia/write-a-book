import { Check, Copy, CornerLeftUp, File, FileText, FolderInput, FolderOutput, FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useApp, type Selection } from "../../store";
import { ENTITY_TYPES } from "../../model/entities";
import { useT } from "../../i18n";
import { ChapterType, DocKind } from "../../model/documents";
import type { MenuEntry } from "../../ui";
import { entityTypeOfScope, folderScopeOf, parseRowKey, rowKey, type RowKey, type RowKind } from "../../model/rowKeys";
import type { SidebarData, SidebarState } from "./useSidebarState";

/** What can be done with the sidebar rows: click (with multiple selection), folders, context menu and renaming. */
export function useRowActions(ui: SidebarState, data: SidebarData, selection: Selection) {
  const t = useT();
  const select = useApp((s) => s.select);
  const createEntity = useApp((s) => s.createEntity);
  const createDoc = useApp((s) => s.createDoc);
  const updateEntity = useApp((s) => s.updateEntity);
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const moveEntity = useApp((s) => s.moveEntity);
  const duplicateEntity = useApp((s) => s.duplicateEntity);
  const duplicateDoc = useApp((s) => s.duplicateDoc);
  const updateMap = useApp((s) => s.updateMap);
  const createFolder = useApp((s) => s.createFolder);
  const renameFolder = useApp((s) => s.renameFolder);
  const relocate = useApp((s) => s.relocate);
  const openChapter = useApp((s) => s.openChapter);
  const { entities, docs, maps, folders } = data;
  const { multi, setMulti, anchor, visibleOrder, setRenaming } = ui;

  /** Row of what's on screen (in a book, the chapter being written or read) */
  const currentKey = !selection ? null
    : "id" in selection ? rowKey(selection.kind, selection.id)
    : selection.kind === "manuscript" ? rowKey("doc", openChapter ?? selection.book)
    : null;
  const isSel = (kind: RowKind, id: string) =>
    currentKey === rowKey(kind, id);

  /* ---------- Actions ---------- */

  const findEntity = (id: string) => entities.find((e) => e.id === id);

  const clickRow = (key: RowKey, e: React.MouseEvent) => {
    const { kind, id } = parseRowKey(key);
    if (kind === "folder") { ui.toggleNode(id); return; }
    if (e.ctrlKey || e.metaKey) {
      const next = new Set(multi.size ? multi : currentKey ? [currentKey] : []);
      if (next.has(key)) next.delete(key); else next.add(key);
      setMulti(next);
      anchor.current = key;
      return;
    }
    if (e.shiftKey && (anchor.current || currentKey)) {
      const order = visibleOrder.current;
      const a = order.indexOf(anchor.current ?? currentKey!);
      const b = order.indexOf(key);
      if (a !== -1 && b !== -1) {
        setMulti(new Set(order.slice(Math.min(a, b), Math.max(a, b) + 1)));
        return;
      }
    }
    setMulti(new Set());
    anchor.current = key;
    select({ kind, id } as { kind: "entity" | "doc" | "map"; id: string });
  };

  /* ---------- Folders ---------- */

  /** Group of a row ("note", "map", entry type…), or null if it doesn't support folders. */
  const scopeOfKey = (key: RowKey) => folderScopeOf(key, { entities, docs, maps });
  const folderOfKey = (key: RowKey): string | null => {
    const { kind, id } = parseRowKey(key);
    const item = kind === "entity" ? findEntity(id) : kind === "doc" ? docs.find((d) => d.id === id) : maps.find((m) => m.id === id);
    const f = item?.folderId ?? null;
    return f && folders.some((x) => x.id === f) ? f : null;
  };
  /** The rows in display order (to move several while keeping that order). */
  const inVisibleOrder = (keys: RowKey[]) => {
    const order = visibleOrder.current;
    return [...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  };
  const groupInNewFolder = (keys: RowKey[]) => {
    const scope = scopeOfKey(keys[0]);
    if (!scope) return;
    const id = createFolder(scope, t.folders.newName, inVisibleOrder(keys.filter((k) => scopeOfKey(k) === scope)));
    setMulti(new Set());
    const type = entityTypeOfScope(scope);
    if (type) ui.setCollapsedGroups((c) => ({ ...c, [`type:${type}`]: false }));
    setRenaming(rowKey("folder", id));
  };
  /** Folder options for a set of rows from the same group. */
  const folderEntries = (keys: RowKey[]): MenuEntry[] => {
    const scope = scopeOfKey(keys[0]);
    if (!scope || keys.some((k) => scopeOfKey(k) !== scope)) return [];
    const current = new Set(keys.map(folderOfKey));
    const out: MenuEntry[] = [{ label: t.folders.group, icon: <FolderPlus size={14} />, onSelect: () => groupInNewFolder(keys) }];
    for (const f of folders.filter((x) => x.scope === scope).sort((a, b) => a.sort - b.sort)) {
      if (current.size === 1 && current.has(f.id)) continue;
      out.push({ label: t.folders.moveTo(f.name || t.common.untitled), icon: <FolderInput size={14} />, onSelect: () => { setMulti(new Set()); relocate(inVisibleOrder(keys), f.id); } });
    }
    const inFolder = [...current].find(Boolean);
    if (inFolder) {
      const name = folders.find((f) => f.id === inFolder)?.name || t.common.untitled;
      out.push({ label: t.actions.moveOut(name), icon: <FolderOutput size={14} />, onSelect: () => { setMulti(new Set()); relocate(inVisibleOrder(keys.filter((k) => folderOfKey(k))), null); } });
    }
    return out;
  };

  /* ---------- Context menu ---------- */

  const menuFor = (key: RowKey): MenuEntry[] => {
    if (multi.size > 1 && multi.has(key)) {
      const fe = folderEntries([...multi]);
      return [
        ...fe, ...(fe.length ? [{ kind: "separator" } as MenuEntry] : []),
        { label: t.actions.deleteMany(multi.size), icon: <Trash2 size={14} />, danger: true, shortcut: t.keys.delete, onSelect: () => ui.setConfirmBulk(true) },
      ];
    }
    const { kind, id } = parseRowKey(key);
    if (kind === "folder") {
      return [
        { label: t.actions.rename, icon: <Pencil size={14} />, shortcut: "F2", onSelect: () => setRenaming(key) },
        { kind: "separator" },
        { label: t.folders.deleteFolder, icon: <Trash2 size={14} />, shortcut: t.keys.delete, danger: true, onSelect: () => ui.setConfirmFolder(id) },
      ];
    }
    const fe = folderEntries([key]);
    const folderPart: MenuEntry[] = fe.length ? [{ kind: "separator" }, ...fe] : [];
    const common = {
      rename: { label: t.actions.rename, icon: <Pencil size={14} />, shortcut: "F2", onSelect: () => setRenaming(key) },
      del: { label: t.actions.delete, icon: <Trash2 size={14} />, shortcut: t.keys.delete, danger: true, onSelect: () => ui.setConfirmDelete(key) },
    };
    if (kind === "map") return [common.rename, ...folderPart, { kind: "separator" }, common.del];
    const d = kind === "doc" ? docs.find((x) => x.id === id) : undefined;
    if (d && d.kind !== DocKind.Note) {
      const add: MenuEntry[] = d.kind === DocKind.Book
        ? [
          { label: t.manuscript.addChapter, icon: <Plus size={14} />, onSelect: () => { ui.expand(d.id); void createDoc(DocKind.Chapter, "", d.id); } },
          { label: t.manuscript.addFreePage, icon: <File size={14} />, onSelect: () => { ui.expand(d.id); void createDoc(DocKind.Chapter, "", d.id, ChapterType.FreePage); } },
        ]
        : [];
      // Free pages aren't on the book page's list: what can be done with them is here (and on the page itself)
      const free = d.chapterType === ChapterType.FreePage;
      const type: MenuEntry[] = d.kind !== DocKind.Chapter ? []
        : free
          ? [
            { label: t.wholeBook.makeChapter, icon: <FileText size={14} />, onSelect: () => updateDocMeta(id, { chapterType: ChapterType.Chapter }) },
            { kind: "separator" },
            { label: t.wholeBook.showPageNumbers, icon: d.pageNumbers ? <Check size={14} /> : undefined, onSelect: () => updateDocMeta(id, { pageNumbers: !d.pageNumbers }) },
          ]
          : [{ label: t.wholeBook.makeFreePage, icon: <File size={14} />, onSelect: () => updateDocMeta(id, { chapterType: ChapterType.FreePage }) }];
      return [common.rename, ...add, { label: t.actions.duplicate, icon: <Copy size={14} />, onSelect: () => void duplicateDoc(id) }, ...type, { kind: "separator" }, common.del];
    }
    if (kind === "doc") {
      return [
        common.rename,
        { label: t.actions.duplicate, icon: <Copy size={14} />, onSelect: () => void duplicateDoc(id) },
        ...folderPart,
        { kind: "separator" },
        common.del,
      ];
    }
    const e = findEntity(id);
    if (!e) return [];
    const parent = e.parentId ? findEntity(e.parentId) : undefined;
    const items: MenuEntry[] = [common.rename];
    if (ENTITY_TYPES[e.type].nestable) {
      items.push({ label: t.types[e.type].addInside, icon: <Plus size={14} />, onSelect: () => {
        ui.expand(e.id);
        void createEntity(e.type, e.id);
      } });
    }
    if (parent) {
      items.push({ label: t.actions.moveOut(parent.name || t.common.unnamed), icon: <CornerLeftUp size={14} />, onSelect: () => moveEntity(e.id, null, "root") });
    }
    items.push({ label: t.actions.duplicate, icon: <Copy size={14} />, onSelect: () => void duplicateEntity(e.id) });
    items.push(...folderPart);
    items.push({ kind: "separator" }, common.del);
    return items;
  };

  const commitRename = (key: RowKey, value: string | null) => {
    setRenaming(null);
    if (value === null) return;
    const { kind, id } = parseRowKey(key);
    if (kind === "folder") renameFolder(id, value.trim() || folders.find((f) => f.id === id)?.name || t.folders.newName);
    else if (kind === "entity") updateEntity(id, { name: value.trim() });
    else if (kind === "map") updateMap(id, { name: value.trim() });
    else updateDocMeta(id, { title: value.trim() });
  };

  return { isSel, findEntity, clickRow, scopeOfKey, folderOfKey, inVisibleOrder, groupInNewFolder, folderEntries, menuFor, commitRename };
}

export type RowActions = ReturnType<typeof useRowActions>;
