import { useState } from "react";
import { Ellipsis } from "lucide-react";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import { DraftInput } from "../../editor/DraftInput";
import type { DocMeta } from "../../model/types";
import { IconButton } from "../../ui";
import { below, useChapterMenu, type Point } from "./useChapterMenu";

/**
 * A chapter in the book page's list: clicking it opens it; ⋯ or right-click, what can be done with it.
 * The title and the summary are edited right there.
 */
export function ChapterCard({ chapter, number, words, pages, firstPage }: {
  chapter: DocMeta;
  number: number;
  words: number;
  /** Not known until it's counted */
  pages: number | undefined;
  firstPage: number | null;
}) {
  const t = useT();
  const locale = useLocale();
  const select = useApp((s) => s.select);
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const [menuAt, setMenuAt] = useState<Point | null>(null);
  const [editing, setEditing] = useState<"title" | "synopsis" | null>(null);
  const menu = useChapterMenu(chapter, {
    at: menuAt,
    onClose: () => setMenuAt(null),
    onRename: () => setEditing("title"),
    onSummary: () => setEditing("synopsis"),
  });

  const input = (field: "title" | "synopsis", className: string, placeholder: string) => (
    <DraftInput variant="bare" autoFocus className={className} value={chapter[field]} placeholder={placeholder} aria-label={placeholder}
      onCommit={(v) => updateDocMeta(chapter.id, { [field]: v })}
      onBlur={() => setEditing(null)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }} />
  );
  const details = (
    <>
      <span className="chapter-list__num">{number}</span>
      <span className="chapter-list__main">
        {editing === "title" ? input("title", "chapter-list__title", t.manuscript.chapter)
          : <span className="chapter-list__title">{chapter.title || t.common.untitled}</span>}
        {editing === "synopsis" ? input("synopsis", "chapter-list__summary", t.manuscript.summaryPlaceholder)
          : chapter.synopsis && <span className="chapter-list__summary">{chapter.synopsis}</span>}
      </span>
      {chapter.status && <span className={`status-pill status-pill--${chapter.status}`}>{t.manuscript.statuses[chapter.status]}</span>}
      <span className="chapter-list__words">
        {words > 0 && pages ? <>{t.manuscript.pages(pages, locale)} · </> : null}
        {t.manuscript.words(words, locale)}
      </span>
      <span className="chapter-list__page">{firstPage ? t.wholeBook.page(firstPage, locale) : null}</span>
    </>
  );

  return (
    <li className="chapter-list__item" onContextMenu={(e) => {
      if (editing) return;
      e.preventDefault();
      setMenuAt({ x: e.clientX, y: e.clientY });
    }}>
      {editing
        ? <div className="chapter-list__open">{details}</div>
        : <button type="button" className="chapter-list__open" onClick={() => select({ kind: "doc", id: chapter.id })}>{details}</button>}
      <IconButton label={t.wholeBook.chapterMenu} icon={<Ellipsis size={16} />} onClick={(e) => setMenuAt(below(e))} />
      {menu}
    </li>
  );
}
