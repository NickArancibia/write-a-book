import { DocKind } from "../model/documents";
import type { DocMeta } from "../model/types";
import type { Selection } from "./types";

/**
 * The screen that shows a selection: a chapter opens within its book, at that chapter. If that book is being read
 * (`current`), it stays in reading.
 */
export function screenFor(sel: Selection, docs: DocMeta[], current: Selection = null): Selection {
  if (sel?.kind !== "doc") return sel;
  const doc = docs.find((d) => d.id === sel.id);
  const book = doc?.kind === DocKind.Chapter ? docs.find((d) => d.id === doc.parentId && d.kind === DocKind.Book) : undefined;
  if (!book) return sel;
  const reading = current?.kind === "manuscript" && current.book === book.id && current.mode === "read";
  return { kind: "manuscript", book: book.id, mode: reading ? "read" : "write", chapter: sel.id };
}
