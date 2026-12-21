import { BookText, FileText, StickyNote, type LucideIcon } from "lucide-react";
import { DocKind } from "../model/documents";
import type { Dict } from "../i18n";

/** Icon of each document kind. */
export const DOC_ICONS: Record<DocKind, LucideIcon> = {
  [DocKind.Note]: StickyNote,
  [DocKind.Book]: BookText,
  [DocKind.Chapter]: FileText,
  [DocKind.Scene]: FileText,
};

/** Name of a document kind, as shown in lists ("Capítulo", "Libro", "Nota"). */
export function docKindLabel(t: Dict, kind: DocKind): string {
  return kind === DocKind.Book ? t.manuscript.book : kind === DocKind.Chapter || kind === DocKind.Scene ? t.manuscript.chapter : t.note.chip;
}
