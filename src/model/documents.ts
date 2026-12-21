/** Document kinds (stored in `documents.kind`). Scenes no longer exist: they were merged into chapters. */
export const DocKind = {
  Note: "note",
  Book: "book",
  Chapter: "chapter",
  /** Legacy: only read when opening an old project, to merge them into their chapter */
  Scene: "scene",
} as const;
export type DocKind = (typeof DocKind)[keyof typeof DocKind];

/** Writing status of a chapter (stored in `documents.status`; "" = no status). */
export const DocStatus = {
  None: "",
  Idea: "idea",
  Draft: "draft",
  Revision: "revision",
  Final: "final",
} as const;
export type DocStatus = (typeof DocStatus)[keyof typeof DocStatus];

/**
 * What a text of a book is (stored in `documents.chapter_type`): a chapter, or a free page (a dedication, an epigraph,
 * "Part I"…). A free page has no heading, isn't numbered as a chapter and has no status, but takes its pages like any chapter.
 */
export const ChapterType = {
  Chapter: "chapter",
  FreePage: "free_page",
} as const;
export type ChapterType = (typeof ChapterType)[keyof typeof ChapterType];

/** Number of each chapter of a book ("Chapter 3"), counting only real chapters; free pages get null. */
export function chapterNumbers(items: { id: string; chapterType: ChapterType }[]): Record<string, number | null> {
  let n = 0;
  return Object.fromEntries(items.map((c) => [c.id, c.chapterType === ChapterType.FreePage ? null : ++n]));
}

/** "3. The harbor", or just the name of a free page (`number` null). */
export const numberedTitle = (number: number | null, title: string) => (number === null ? title : `${number}. ${title}`);

/** Whether a chapter's pages show their number: only a free page can hide them (the choice is kept if it becomes a chapter). */
export const showsPageNumbers = (d: { chapterType: ChapterType; pageNumbers: boolean }) =>
  d.chapterType !== ChapterType.FreePage || d.pageNumbers;

export const DOC_STATUS_ORDER: DocStatus[] = [DocStatus.None, DocStatus.Idea, DocStatus.Draft, DocStatus.Revision, DocStatus.Final];

/** How a text is stored: editor JSON ("rich"). "markdown" is legacy: old texts, or an editing mode that no longer exists (its text is JSON too). */
export const TextFormat = {
  Rich: "rich",
  Markdown: "markdown",
} as const;
export type TextFormat = (typeof TextFormat)[keyof typeof TextFormat];
