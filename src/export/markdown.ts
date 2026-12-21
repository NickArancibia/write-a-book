import { jsonToMarkdown } from "../editor/markdown";
import { chapterHeading, type ExportBook } from "./book";

/**
 * The book as one Markdown file: the title (if there's a title page) as `#`, each chapter as `##` (a free page is only its text).
 * Scene breaks are written as `* * *` (also a Markdown separator, and how the writer types them).
 */
export function bookToMarkdown(book: ExportBook): string {
  const parts: string[] = [];
  if (book.options.titlePage && book.title) parts.push(`# ${book.title}`);
  for (const ch of book.chapters) {
    const head = chapterHeading(book, ch);
    const heading = head ? [head.label, head.title].filter(Boolean).join(": ") : "";
    if (heading) parts.push(`## ${heading}`);
    const text = jsonToMarkdown(ch.doc).replace(/^---$/gm, "* * *");
    if (text) parts.push(text);
  }
  return parts.join("\n\n") + "\n";
}
