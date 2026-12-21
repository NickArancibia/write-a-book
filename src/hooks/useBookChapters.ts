import { useMemo } from "react";
import { useApp } from "../store";
import { DocKind } from "../model/documents";
import type { DocMeta } from "../model/types";

const byOrder = (a: DocMeta, b: DocMeta) => a.sort - b.sort;

/** Chapters of a book, in manuscript order. */
export function bookChapters(docs: DocMeta[], bookId: string): DocMeta[] {
  return docs.filter((d) => d.kind === DocKind.Chapter && d.parentId === bookId).sort(byOrder);
}

/** Every book with its chapters, in manuscript order. */
export function useBookChapters(): { book: DocMeta; chapters: DocMeta[] }[] {
  const docs = useApp((s) => s.docs);
  return useMemo(
    () => docs.filter((d) => d.kind === DocKind.Book).sort(byOrder).map((book) => ({ book, chapters: bookChapters(docs, book.id) })),
    [docs],
  );
}
