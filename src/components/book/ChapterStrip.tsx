import { useMemo } from "react";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import { wordsOf } from "../../editor/words";
import { ChapterType } from "../../model/documents";
import { DraftInput } from "../../editor/DraftInput";
import { Checkbox } from "../../ui";

/**
 * A chapter's status, summary and words, in the top margin of its first page (they aren't part of the book).
 * Only to be seen: they're changed on the book page (see ChapterCard). A free page isn't on that list, so its name
 * (not written on the page, only for lists and the sidebar) and its page numbers are changed right here.
 */
export function ChapterStrip({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const doc = useApp((s) => s.docs.find((d) => d.id === id));
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const content = useApp((s) => s.contents[id]);
  const words = useMemo(() => wordsOf(content), [content]);
  if (!doc) return null;

  return (
    <div className="chapter-strip">
      {doc.chapterType === ChapterType.FreePage ? (
        <>
          <DraftInput key={id} variant="bare" className="chapter-strip__name" value={doc.title}
            placeholder={t.manuscript.freePageName} aria-label={t.manuscript.freePageName}
            onCommit={(title) => updateDocMeta(id, { title })}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }} />
          <span className="chapter-strip__toggle">
            <Checkbox checked={doc.pageNumbers} onChange={(pageNumbers) => updateDocMeta(id, { pageNumbers })} label={t.manuscript.pageNumber} />
          </span>
        </>
      ) : (
        <>
          {doc.status && <span className={`status-pill status-pill--${doc.status}`}>{t.manuscript.statuses[doc.status]}</span>}
          <span className="chapter-strip__summary">{doc.synopsis}</span>
        </>
      )}
      <span className="chapter-strip__words">{t.manuscript.words(words, locale)}</span>
    </div>
  );
}
