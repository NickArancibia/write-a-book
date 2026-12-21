import { ExportFormat, type ExportBook } from "./book";

export { ExportFormat, collectBook, exportFileName, type ExportBook, type ExportOptions } from "./book";
export { saveFile } from "./saveFile";

/**
 * Builds the file for a format. Each generator is loaded only when used (Word, PDF and EPUB bring
 * their own libraries, which the app doesn't need until someone exports).
 */
export async function renderExport(book: ExportBook, format: ExportFormat, onProgress?: (done: number, total: number) => void): Promise<Uint8Array> {
  switch (format) {
    case ExportFormat.Docx: {
      const [{ bookToDocx }, files] = await Promise.all([import("./docx"), import("./fontFiles")]);
      const faces = async (font: Parameters<typeof files.fontFileBytes>[0]) => {
        const [regular, italic, bold, boldItalic] = await Promise.all(
          [[false, false], [false, true], [true, false], [true, true]].map(async ([b, i]) => files.woffToSfnt(await files.fontFileBytes(font, { bold: b, italic: i }))),
        );
        return { name: font.family, regular, bold, italic, boldItalic };
      };
      return bookToDocx(book, await Promise.all(files.fontsUsed(book, false).map(faces)));
    }
    case ExportFormat.Pdf: return (await import("./pdf")).bookToPdf(book, onProgress);
    case ExportFormat.Epub: return (await import("./epub")).bookToEpub(book);
    case ExportFormat.Markdown: return new TextEncoder().encode((await import("./markdown")).bookToMarkdown(book));
  }
}
