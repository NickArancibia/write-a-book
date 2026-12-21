import { useState, type ReactNode } from "react";
import { Check, Copy, File, FileText, Pencil, TextQuote, Trash2 } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { ChapterType, DOC_STATUS_ORDER } from "../../model/documents";
import type { DocMeta } from "../../model/types";
import { ConfirmDialog, Menu, type MenuEntry } from "../../ui";

export interface Point { x: number; y: number }

/** Where a menu opened by a button goes: right below it. */
export function below(e: React.MouseEvent): Point {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left, y: r.bottom + 4 };
}

/**
 * Everything that can be done with a chapter or a free page: its menu, open while there's an `at`, and the dialogs it leads to.
 * A free page has no summary or status, but can hide its page numbers. Used by the book page's list (chapters only)
 * and the writing index (both).
 */
export function useChapterMenu(doc: DocMeta, { at, onClose, onRename, onSummary }: {
  at: Point | null;
  onClose: () => void;
  onRename: () => void;
  onSummary: () => void;
}): ReactNode {
  const t = useT();
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const duplicateDoc = useApp((s) => s.duplicateDoc);
  const deleteDoc = useApp((s) => s.deleteDoc);
  const { id } = doc;
  const [confirming, setConfirming] = useState(false);

  // The closing menu gives the focus back first
  const later = (action: () => void) => () => { setTimeout(action, 30); };
  const free = doc.chapterType === ChapterType.FreePage;
  const items: MenuEntry[] = [
    { label: t.actions.rename, icon: <Pencil size={14} />, onSelect: later(onRename) },
    ...(free ? [] : [{ label: doc.synopsis ? t.wholeBook.editSummary : t.wholeBook.addSummary, icon: <TextQuote size={14} />, onSelect: later(onSummary) }]),
    { label: t.actions.duplicate, icon: <Copy size={14} />, onSelect: () => void duplicateDoc(id) },
    free
      ? { label: t.wholeBook.makeChapter, icon: <FileText size={14} />, onSelect: () => updateDocMeta(id, { chapterType: ChapterType.Chapter }) }
      : { label: t.wholeBook.makeFreePage, icon: <File size={14} />, onSelect: () => updateDocMeta(id, { chapterType: ChapterType.FreePage }) },
    { kind: "separator" },
    ...(free
      ? [{
        label: t.wholeBook.showPageNumbers,
        icon: doc.pageNumbers ? <Check size={14} /> : undefined,
        onSelect: () => updateDocMeta(id, { pageNumbers: !doc.pageNumbers }),
      }]
      : [
        { kind: "heading", label: t.manuscript.status } as MenuEntry,
        ...DOC_STATUS_ORDER.map((status): MenuEntry => ({
          label: t.manuscript.statuses[status],
          icon: status === doc.status ? <Check size={14} /> : undefined,
          onSelect: () => updateDocMeta(id, { status }),
        })),
      ]),
    { kind: "separator" },
    { label: t.actions.delete, icon: <Trash2 size={14} />, danger: true, onSelect: () => setConfirming(true) },
  ];

  return (
    <>
      {at && <Menu at={at} items={items} ariaLabel={free ? t.wholeBook.freePageMenu : t.wholeBook.chapterMenu} onClose={onClose} />}
      {confirming && (
        <ConfirmDialog
          title={t.note.confirmTitle}
          message={t.common.deleteForever(doc.title || (free ? t.manuscript.freePage : t.common.untitled))}
          confirmLabel={t.common.delete}
          cancelLabel={t.common.cancel}
          danger
          onCancel={() => setConfirming(false)}
          onConfirm={() => { setConfirming(false); void deleteDoc(id); }}
        />
      )}
    </>
  );
}
