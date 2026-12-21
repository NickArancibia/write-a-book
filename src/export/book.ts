import type { JSONContent } from "@tiptap/core";
import { DocKind, chapterNumbers, showsPageNumbers } from "../model/documents";
import type { DocMeta } from "../model/types";
import { parseRichJSON, withoutReminders } from "../lib/richText";
import type { BookFormat } from "../editor/bookFormat";

/** Output formats of the export. */
export const ExportFormat = {
  Docx: "docx",
  Pdf: "pdf",
  Epub: "epub",
  Markdown: "md",
} as const;
export type ExportFormat = (typeof ExportFormat)[keyof typeof ExportFormat];

export interface ExportOptions {
  /** A first page with the book's title */
  titlePage: boolean;
  /** "Chapter 1" above each chapter's title */
  numberChapters: boolean;
}

export interface ExportChapter {
  /** Chapter number, from 1 (free pages aren't counted); null = a free page: no heading, only its text */
  number: number | null;
  /** Position in the book, from 1, counting free pages too */
  position: number;
  title: string;
  /** Whether its pages show their number */
  pageNumbers: boolean;
  /** Text of the chapter (editor JSON), without pending items or comments; null if empty */
  doc: JSONContent | null;
}

/** Everything an exporter needs: what to write and how it should look. */
export interface ExportBook {
  title: string;
  chapters: ExportChapter[];
  format: BookFormat;
  options: ExportOptions;
  /** Language of the text, for the "Chapter" label and the book's language tag */
  lang: "es" | "en";
  /** Word used to number chapters ("Capítulo" / "Chapter") */
  chapterWord: string;
}

const isEmptyDoc = (doc: JSONContent | null) =>
  !doc?.content?.some((n) => n.type !== "paragraph" || (n.content?.length ?? 0) > 0);

/** The book's chapters (and free pages) in manuscript order, ready to export. */
export function collectBook(
  book: DocMeta, docs: DocMeta[], contents: Record<string, string>,
  format: BookFormat, options: ExportOptions, lang: "es" | "en", chapterWord: string,
): ExportBook {
  const items = docs.filter((d) => d.kind === DocKind.Chapter && d.parentId === book.id).sort((a, b) => a.sort - b.sort);
  const numbers = chapterNumbers(items);
  const chapters = items.map((d, i): ExportChapter => {
    const doc = parseRichJSON(contents[d.id]);
    return {
      number: numbers[d.id], position: i + 1, title: d.title.trim(), pageNumbers: showsPageNumbers(d),
      doc: isEmptyDoc(doc) ? null : withoutReminders(doc!),
    };
  });
  return { title: book.title.trim(), chapters, format, options, lang, chapterWord };
}

/** What goes above a chapter: an optional "Chapter N" label and the title (either can be missing). Null for a free page. */
export function chapterHeading(book: ExportBook, ch: ExportChapter): { label: string; title: string } | null {
  if (ch.number === null) return null;
  return { label: book.options.numberChapters ? `${book.chapterWord} ${ch.number}` : "", title: ch.title };
}

/** A file name from the book's title (without characters that file systems reject). */
export function exportFileName(title: string, format: ExportFormat, fallback: string): string {
  const base = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim() || fallback;
  return `${base}.${format}`;
}

/** Point size of the book's text: the editor's scale is 18 px = 11 pt (see pageGeometry). */
export const PX_TO_PT = 11 / 18;
