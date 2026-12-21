import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { ChapterType, chapterNumbers } from "../../model/documents";
import type { DocMeta } from "../../model/types";
import { DraftInput } from "../../editor/DraftInput";
import { ConfirmDialog, Menu } from "../../ui";
import { useChapterMenu, type Point } from "./useChapterMenu";

/**
 * The book's chapters (and free pages, without a number) with the page each one starts on; clicking one goes there,
 * right-clicking opens what can be done with it (the same menu as on the book page). Ctrl/Shift+click selects several,
 * like in the sidebar, to delete them at once.
 */
export function ChapterIndex({ chapters, first, current, onPick }: {
  chapters: DocMeta[];
  first: Record<string, number | null>;
  /** Chapter on screen */
  current: string;
  onPick: (id: string) => void;
}) {
  const t = useT();
  const list = useRef<HTMLOListElement>(null);
  const numbers = chapterNumbers(chapters);
  const deleteDoc = useApp((s) => s.deleteDoc);
  const [multi, setMulti] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const [bulkAt, setBulkAt] = useState<Point | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Only what's still in the book (one may have been deleted elsewhere)
  const selected = chapters.filter((c) => multi.has(c.id)).map((c) => c.id);

  const click = (id: string, e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) {
      const next = new Set(multi.size ? multi : [current]);
      if (next.has(id)) next.delete(id); else next.add(id);
      setMulti(next);
      anchor.current = id;
      return;
    }
    if (e.shiftKey) {
      const ids = chapters.map((c) => c.id);
      const a = ids.indexOf(anchor.current ?? current);
      const b = ids.indexOf(id);
      if (a !== -1 && b !== -1) { setMulti(new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1))); return; }
    }
    setMulti(new Set());
    anchor.current = id;
    onPick(id);
  };
  /** Right-click on one of several selected: what can be done with all of them */
  const bulkMenu = (id: string, at: Point) => {
    if (selected.length < 2 || !multi.has(id)) { setMulti(new Set()); return false; }
    setBulkAt(at);
    return true;
  };

  // Keep the current chapter in view (only this list scrolls, never the page)
  useEffect(() => {
    const el = list.current;
    const item = el?.querySelector<HTMLElement>(".is-current");
    if (!el || !item) return;
    const box = el.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (r.top < box.top) el.scrollTop -= box.top - r.top;
    else if (r.bottom > box.bottom) el.scrollTop += r.bottom - box.bottom;
  }, [current]);

  return (
    <>
      <ol ref={list} onKeyDown={(e) => { if (e.key === "Escape" && multi.size) { e.stopPropagation(); setMulti(new Set()); } }}>
        {chapters.map((c) => (
          <IndexRow key={c.id} chapter={c} number={numbers[c.id]} page={first[c.id]} current={c.id === current}
            selected={selected.length > 1 && multi.has(c.id)} onClick={(e) => click(c.id, e)} onBulkMenu={(at) => bulkMenu(c.id, at)} />
        ))}
      </ol>
      {bulkAt && (
        <Menu at={bulkAt} ariaLabel={t.wholeBook.index} onClose={() => setBulkAt(null)} items={[
          { label: t.actions.deleteMany(selected.length), icon: <Trash2 size={14} />, danger: true, onSelect: () => setConfirming(true) },
        ]} />
      )}
      {confirming && (
        <ConfirmDialog
          title={t.actions.deleteManyTitle(selected.length)}
          message={t.actions.deleteManyBody}
          confirmLabel={t.common.delete}
          cancelLabel={t.common.cancel}
          danger
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            setConfirming(false);
            setMulti(new Set());
            for (const id of selected) await deleteDoc(id);
          }}
        />
      )}
    </>
  );
}

function IndexRow({ chapter, number, page, current, selected, onClick, onBulkMenu }: {
  chapter: DocMeta;
  number: number | null;
  page: number | null;
  current: boolean;
  /** One of several selected with Ctrl/Shift */
  selected: boolean;
  onClick: (e: React.MouseEvent) => void;
  /** True if the right-click opened the menu for all the selected ones */
  onBulkMenu: (at: Point) => boolean;
}) {
  const t = useT();
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const [menuAt, setMenuAt] = useState<Point | null>(null);
  const [editing, setEditing] = useState<"title" | "synopsis" | null>(null);
  const menu = useChapterMenu(chapter, {
    at: menuAt,
    onClose: () => setMenuAt(null),
    onRename: () => setEditing("title"),
    onSummary: () => setEditing("synopsis"),
  });
  const free = chapter.chapterType === ChapterType.FreePage;
  const name = free ? t.manuscript.freePage : t.manuscript.chapter;

  const input = (field: "title" | "synopsis", className: string, placeholder: string) => (
    <DraftInput variant="bare" autoFocus className={className} value={chapter[field]} placeholder={placeholder} aria-label={placeholder}
      onCommit={(v) => updateDocMeta(chapter.id, { [field]: v })}
      onBlur={() => setEditing(null)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }} />
  );
  const details = (
    <>
      <span className="chapter-index__num">{number ?? ""}</span>
      <span className="chapter-index__main">
        {editing === "title" ? input("title", "chapter-index__title", name)
          : <span className={`chapter-index__title ${chapter.title ? "" : "is-unnamed"}`}>{chapter.title || (free ? name : t.common.untitled)}</span>}
        {editing === "synopsis" && input("synopsis", "chapter-index__summary", t.manuscript.summaryPlaceholder)}
      </span>
      <span className="chapter-index__page">{page ?? ""}</span>
    </>
  );
  const cls = [current && "is-current", selected && "is-selected", menuAt && "menu-open"].filter(Boolean).join(" ");

  return (
    <li onContextMenu={(e) => {
      if (editing) return;
      e.preventDefault();
      const at = { x: e.clientX, y: e.clientY };
      if (!onBulkMenu(at)) setMenuAt(at);
    }}>
      {editing
        ? <div className={`chapter-index__row is-editing ${cls}`}>{details}</div>
        : (
          <button type="button" className={`chapter-index__row ${cls}`} aria-current={current || undefined} onClick={onClick}>
            {details}
          </button>
        )}
      {menu}
    </li>
  );
}
