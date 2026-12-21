import { useApp } from "../../store";
import { ENTITY_ORDER, ENTITY_TYPES } from "../../model/entities";
import { useT } from "../../i18n";
import { withDescendants } from "../../model/ordering";
import { Button, ConfirmDialog, Menu, Modal } from "../../ui";
import { parseRowKey, type RowKey } from "../../model/rowKeys";
import type { SidebarData } from "./useSidebarState";

/** "New entry" menu of the World section: one option per entry type. */
export function AddEntryMenu({ at, onClose }: { at: { x: number; y: number }; onClose: () => void }) {
  const t = useT();
  const createEntity = useApp((s) => s.createEntity);
  return (
    <Menu
      at={at}
      ariaLabel={t.sidebar.newEntry}
      onClose={onClose}
      items={ENTITY_ORDER.map((type) => {
        const Icon = ENTITY_TYPES[type].icon;
        return { label: t.types[type].create, icon: <Icon size={14} />, onSelect: () => void createEntity(type) };
      })}
    />
  );
}

/** Confirmation to delete the multiple selection (entries with their contents, documents and maps). */
export function BulkDeleteDialog({ keys, entities, onCancel, onConfirm }: {
  keys: RowKey[]; entities: SidebarData["entities"]; onCancel: () => void; onConfirm: () => void;
}) {
  const t = useT();
  const deleteEntities = useApp((s) => s.deleteEntities);
  const deleteDoc = useApp((s) => s.deleteDoc);
  const deleteMap = useApp((s) => s.deleteMap);
  const rows = keys.map(parseRowKey);
  const entityIds = rows.filter((r) => r.kind === "entity").map((r) => r.id);
  const contained = withDescendants(entities, entityIds).length - entityIds.length;
  return (
    <ConfirmDialog
      title={t.actions.deleteManyTitle(keys.length)}
      message={t.actions.deleteManyBody + (contained ? t.actions.alsoContained(contained) : "")}
      confirmLabel={t.common.delete}
      cancelLabel={t.common.cancel}
      danger
      onCancel={onCancel}
      onConfirm={async () => {
        onConfirm();
        await deleteEntities(entityIds);
        for (const r of rows) {
          if (r.kind === "doc") await deleteDoc(r.id);
          if (r.kind === "map") await deleteMap(r.id);
        }
      }}
    />
  );
}

/** Deleting a folder: only the folder (its items go back to the group) or with its contents. */
export function FolderDeleteDialog({ folderId, data, onClose: close }: { folderId: string; data: SidebarData; onClose: () => void }) {
  const t = useT();
  const deleteFolder = useApp((s) => s.deleteFolder);
  const { entities, docs, maps, folders } = data;
  const f = folders.find((x) => x.id === folderId);
  if (!f) return null;
  const n = entities.filter((e) => e.folderId === f.id && !e.parentId).length + docs.filter((d) => d.folderId === f.id).length + maps.filter((m) => m.folderId === f.id).length;
  return (
    <Modal
      title={t.folders.deleteTitle(f.name || t.common.untitled)}
      onClose={close}
      actions={n === 0 ? (
        <>
          <Button variant="ghost" onClick={close}>{t.common.cancel}</Button>
          <Button variant="danger" onClick={() => { close(); void deleteFolder(f.id, false); }}>{t.common.delete}</Button>
        </>
      ) : (
        <>
          <Button variant="ghost" onClick={close}>{t.common.cancel}</Button>
          <Button autoFocus onClick={() => { close(); void deleteFolder(f.id, false); }}>{t.folders.onlyFolder}</Button>
          <Button variant="danger" onClick={() => { close(); void deleteFolder(f.id, true); }}>{t.folders.withContents}</Button>
        </>
      )}
    >
      <p>{n === 0 ? t.folders.emptyBody : `${t.folders.deleteBody(n)} ${t.folders.onlyFolderHint}`}</p>
    </Modal>
  );
}

/** Confirmation to delete one row (entry with what it contains, book with its chapters, note or map). */
export function RowDeleteDialog({ rowKey: key, data, onClose }: { rowKey: RowKey; data: SidebarData; onClose: () => void }) {
  const t = useT();
  const deleteEntity = useApp((s) => s.deleteEntity);
  const deleteDoc = useApp((s) => s.deleteDoc);
  const deleteMap = useApp((s) => s.deleteMap);
  const { entities, docs, maps } = data;
  const docDescendants = (docId: string): string[] =>
    docs.filter((d) => d.parentId === docId).flatMap((d) => [d.id, ...docDescendants(d.id)]);
  const deleting = (() => {
    const { kind, id } = parseRowKey(key);
    if (kind === "map") {
      const m = maps.find((x) => x.id === id);
      return { name: "", title: t.map.deleteMapTitle, extra: t.map.deleteMap(m?.name || t.common.untitled), run: () => deleteMap(id) };
    }
    if (kind === "doc") {
      const d = docs.find((x) => x.id === id);
      const inside = docDescendants(id).length;
      return { name: d?.title || t.common.untitled, title: t.note.confirmTitle, extra: inside ? t.manuscript.alsoContents(inside) : "", run: () => deleteDoc(id) };
    }
    const e = entities.find((x) => x.id === id);
    const contained = withDescendants(entities, [id]).length - 1;
    return {
      name: e?.name || t.common.unnamed, title: t.entity.confirmTitle,
      extra: contained ? t.actions.alsoContained(contained) : "", run: () => deleteEntity(id),
    };
  })();
  return (
    <ConfirmDialog
      title={deleting.title}
      message={deleting.name ? t.common.deleteForever(deleting.name) + deleting.extra : deleting.extra}
      confirmLabel={t.common.delete}
      cancelLabel={t.common.cancel}
      danger
      onCancel={onClose}
      onConfirm={() => { onClose(); void deleting.run(); }}
    />
  );
}
