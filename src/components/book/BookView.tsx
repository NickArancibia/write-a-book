import { useMemo, useState } from "react";
import { BookOpen, BookText, FileOutput, PenLine, Plus, Trash2 } from "lucide-react";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import { RichText } from "../../editor/RichText";
import { WRITING_FONTS } from "../../editor/fonts";
import { bookFormatStyle, PAGE_SIZE_ORDER, type PageSize } from "../../editor/bookFormat";
import { useChapterPages } from "../../editor/chapterLayout";
import { numberPages } from "../../model/pageNumbers";
import { wordsOf } from "../../editor/words";
import { DraftInput } from "../../editor/DraftInput";
import { Badge, Button, Checkbox, ConfirmDialog, Field, IconButton, Segmented, Select, Stepper } from "../../ui";
import { TEXT_LANGUAGES, type TextLanguage } from "../../model/language";
import { ChapterType, DocKind } from "../../model/documents";
import { bookChapters } from "../../hooks/useBookChapters";
import { ChapterCard } from "./ChapterCard";
import { ExportDialog } from "./ExportDialog";

/** Development only: #preview&view=export opens the book with the export dialog */
const previewExport = import.meta.env.DEV && location.hash.includes("view=export");

/** Book page: synopsis, chapters and manuscript format. */
export function BookView({ id }: { id: string }) {
  const t = useT();
  const locale = useLocale();
  const book = useApp((s) => s.docs.find((d) => d.id === id));
  const docs = useApp((s) => s.docs);
  const contents = useApp((s) => s.contents);
  const bookFormat = useApp((s) => s.bookFormat);
  const setBookFormat = useApp((s) => s.setBookFormat);
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const updateDocContent = useApp((s) => s.updateDocContent);
  const createDoc = useApp((s) => s.createDoc);
  const deleteDoc = useApp((s) => s.deleteDoc);
  const select = useApp((s) => s.select);
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(previewExport);

  const chapters = useMemo(() => bookChapters(docs, id), [docs, id]);
  const wordsOfChapter = (cid: string) => wordsOf(contents[cid]);
  const total = chapters.reduce((n, c) => n + wordsOfChapter(c.id), 0);
  const pages = useChapterPages(
    chapters.map((c) => ({ id: c.id, title: c.title, content: contents[c.id] ?? "" })),
    bookFormat,
  );
  const numbers = numberPages(chapters.map((c) => c.id), pages);
  // Free pages (dedications, part pages…) take up pages but aren't listed: this list is for chapters
  const realChapters = chapters.filter((c) => c.chapterType === ChapterType.Chapter);
  if (!book) return null;
  const bookId = book.id;
  const inside = chapters.length;
  const decimal = (value: string) => Number(value).toLocaleString(locale);

  return (
    <div className="editor-page book-page">
      <header className="page-head">
        <Badge icon={<BookText size={12} />}>{t.manuscript.book}</Badge>
        <div className="page-head__actions">
          <Button size="sm" variant="ghost" icon={<FileOutput size={14} />} onClick={() => setExporting(true)}>{t.export.button}</Button>
          <IconButton label={t.note.delete} tone="danger" icon={<Trash2 size={16} />} onClick={() => setConfirming(true)} />
        </div>
      </header>
      <DraftInput
        key={book.id}
        variant="display"
        className="page-title"
        placeholder={t.manuscript.book}
        value={book.title}
        autoFocus={book.title === ""}
        onCommit={(title) => updateDocMeta(bookId, { title })}
      />
      <p className="book-stats">
        {realChapters.length} {t.manuscript.chapters.toLowerCase()} · {t.manuscript.words(total, locale)}
        {numbers.total ? <> · {t.manuscript.pages(numbers.total, locale)}</> : null}
      </p>
      {inside > 0 && (
        <div className="book-open">
          <Button icon={<PenLine size={15} />} onClick={() => select({ kind: "manuscript", book: bookId, mode: "write" })}>{t.wholeBook.openWrite}</Button>
          <Button icon={<BookOpen size={15} />} onClick={() => select({ kind: "manuscript", book: bookId, mode: "read" })}>{t.wholeBook.openRead}</Button>
        </div>
      )}

      <Field as="div" label={t.manuscript.synopsis}>
        <RichText ownerId={book.id} field="content" value={contents[book.id] ?? ""} placeholder={t.manuscript.synopsisPlaceholder}
          onChange={(v) => updateDocContent(book.id, v)} />
      </Field>

      <section className="book-section">
        <h4 className="section-label">{t.manuscript.chapters}</h4>
        {realChapters.length === 0 && <p className="home-muted">{t.manuscript.noChapters}</p>}
        <ol className="chapter-list">
          {realChapters.map((c, i) => (
            <ChapterCard key={c.id} chapter={c} number={i + 1} words={wordsOfChapter(c.id)} pages={pages[c.id]} firstPage={numbers.first[c.id]} />
          ))}
        </ol>
        <Button size="sm" icon={<Plus size={14} />} onClick={() => void createDoc(DocKind.Chapter, "", book.id)}>{t.manuscript.addChapter}</Button>
      </section>

      <section className="book-section">
        <h4 className="section-label">{t.manuscript.format}</h4>
        <p className="page-hint">{t.manuscript.formatHint}</p>
        <div className="book-format">
          <div className="book-format__controls">
            <Field as="div" label={t.manuscript.language}>
              <Select value={bookFormat.language} searchThreshold={99} onChange={(language) => setBookFormat({ language: language as TextLanguage })}
                options={TEXT_LANGUAGES.map((l) => ({ value: l, label: t.manuscript.languages[l] }))} />
            </Field>
            <Field as="div" label={t.manuscript.pageSize}>
              <Select value={bookFormat.page} searchThreshold={99} onChange={(page) => setBookFormat({ page: page as PageSize })}
                options={PAGE_SIZE_ORDER.map((id) => ({ value: id, label: t.manuscript.pageSizes[id] }))} />
            </Field>
            <Field as="div" label={t.manuscript.font}>
              <Select value={bookFormat.font} searchThreshold={99} onChange={(font) => setBookFormat({ font })}
                options={WRITING_FONTS.map((f) => ({ value: f.id, label: f.label, fontFamily: f.css }))} />
            </Field>
            <Field as="div" label={t.manuscript.size}>
              <Stepper value={bookFormat.size} min={12} max={32} ariaLabel={t.manuscript.size} onChange={(size) => setBookFormat({ size })} />
            </Field>
            <Field as="div" label={t.manuscript.lineHeight}>
              <Segmented size="md" ariaLabel={t.manuscript.lineHeight} value={String(bookFormat.lineHeight)}
                onChange={(v) => setBookFormat({ lineHeight: Number(v) })}
                options={["1.3", "1.5", "1.7", "2"].map((value) => ({ value, label: decimal(value) }))} />
            </Field>
            <Field as="div" label={t.manuscript.indent}>
              <Segmented size="md" ariaLabel={t.manuscript.indent} value={String(bookFormat.indent)}
                onChange={(v) => setBookFormat({ indent: Number(v) })}
                options={[{ value: "0", label: t.manuscript.none }, { value: "1", label: "1" }, { value: "1.5", label: decimal("1.5") }, { value: "2", label: "2" }]} />
            </Field>
            <Field as="div" label={t.manuscript.spacing}>
              <Segmented size="md" ariaLabel={t.manuscript.spacing} value={String(bookFormat.spacing)}
                onChange={(v) => setBookFormat({ spacing: Number(v) })}
                options={[{ value: "0", label: t.manuscript.none }, { value: "0.5", label: decimal("0.5") }, { value: "1", label: "1" }]} />
            </Field>
            <Checkbox checked={bookFormat.justify} onChange={(justify) => setBookFormat({ justify })} label={t.manuscript.justify} />
          </div>
          <div className="book-format__preview manuscript-page" style={bookFormatStyle(bookFormat)}>
            <div className="rich rich--manuscript">
              {t.manuscript.sample.map((para, i) => <p key={i}>{para}</p>)}
            </div>
          </div>
        </div>
      </section>

      {confirming && (
        <ConfirmDialog
          title={t.note.confirmTitle}
          message={t.common.deleteForever(book.title || t.common.untitled) + (inside ? t.manuscript.alsoContents(inside) : "")}
          confirmLabel={t.common.delete}
          cancelLabel={t.common.cancel}
          danger
          onCancel={() => setConfirming(false)}
          onConfirm={() => { setConfirming(false); void deleteDoc(book.id); }}
        />
      )}
      {exporting && <ExportDialog bookId={bookId} onClose={() => setExporting(false)} />}
    </div>
  );
}
