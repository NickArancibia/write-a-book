import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { markdownToJSON } from "../../editor/convert";
import { DEFAULT_BOOK_FORMAT, PageSize } from "../../editor/bookFormat";
import { ChapterType, DocKind, DocStatus, TextFormat } from "../../model/documents";
import type { DocMeta } from "../../model/types";
import { collectBook, exportFileName, type ExportBook } from "../book";
import { bookToMarkdown } from "../markdown";
import { bookToEpub } from "../epub";
import { bookToDocx } from "../docx";

const doc = (id: string, kind: DocMeta["kind"], title: string, parentId: string | null, sort: number): DocMeta => ({
  id, kind, title, parentId, sort, format: TextFormat.Rich, status: DocStatus.None, synopsis: "", chapterType: ChapterType.Chapter, pageNumbers: true, createdAt: "", updatedAt: "",
});
const rich = (md: string) => JSON.stringify(markdownToJSON(md, { detectPending: false }));

const docs = [
  doc("b", DocKind.Book, "The Lighthouse & Co", null, 1),
  doc("c2", DocKind.Chapter, "Second", "b", 3),
  doc("c1", DocKind.Chapter, "First", "b", 2),
  doc("c3", DocKind.Chapter, "", "b", 4),
  doc("other", DocKind.Chapter, "Elsewhere", "x", 1),
];
const contents = {
  c1: rich("The fog rose **slowly** from the *port*.\n\nShe counted the steps.\n\n***\n\nNobody had climbed in years."),
  c2: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [
    { type: "text", text: "A note " }, { type: "text", text: "to check", marks: [{ type: "pending", attrs: { id: "p1" } }] }, { type: "text", text: " <later> & more.", marks: [{ type: "comment", attrs: { id: "k1", text: "Say it better" } }] },
  ] }] }),
  c3: "",
};

const makeBook = (opts = { titlePage: true, numberChapters: true }): ExportBook =>
  collectBook(docs[0], docs, contents, { ...DEFAULT_BOOK_FORMAT, page: PageSize.A5 }, opts, "en", "Chapter");

describe("collectBook", () => {
  it("takes the book's chapters in manuscript order, without pending items or comments", () => {
    const book = makeBook();
    expect(book.chapters.map((c) => [c.number, c.title])).toEqual([[1, "First"], [2, "Second"], [3, ""]]);
    expect(JSON.stringify(book.chapters[1].doc)).not.toMatch(/pending|comment|Say it better/);
    expect(book.chapters[2].doc).toBeNull();
  });

  it("file names drop characters file systems reject", () => {
    expect(exportFileName('A/B: "c"?', "pdf", "Book")).toBe("AB c.pdf");
    expect(exportFileName("  ", "md", "Book")).toBe("Book.md");
  });
});

describe("Markdown", () => {
  it("title, numbered chapters, scene breaks as * * *", () => {
    const md = bookToMarkdown(makeBook());
    expect(md).toContain("# The Lighthouse & Co");
    expect(md).toContain("## Chapter 1: First");
    expect(md).toContain("## Chapter 3");
    expect(md).toContain("* * *");
    expect(md).not.toContain("==");
  });

  it("without title page or numbers", () => {
    const md = bookToMarkdown(makeBook({ titlePage: false, numberChapters: false }));
    expect(md.startsWith("## First")).toBe(true);
    expect(md).not.toContain("Chapter");
  });
});

describe("EPUB", () => {
  it("has the required structure, one page per chapter and escaped text", async () => {
    const zip = await JSZip.loadAsync(await bookToEpub(makeBook(), "test-id", new Date("2026-01-02T03:04:05.678Z")));
    const names = Object.keys(zip.files);
    expect(names[0]).toBe("mimetype");
    expect(await zip.file("mimetype")!.async("string")).toBe("application/epub+zip");
    for (const f of ["META-INF/container.xml", "OEBPS/content.opf", "OEBPS/nav.xhtml", "OEBPS/toc.ncx", "OEBPS/styles.css", "OEBPS/title.xhtml", "OEBPS/chapter-001.xhtml", "OEBPS/chapter-003.xhtml"]) {
      expect(names).toContain(f);
    }
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    expect(opf).toContain("<dc:title>The Lighthouse &amp; Co</dc:title>");
    expect(opf).toContain("2026-01-02T03:04:05Z");
    const ch2 = await zip.file("OEBPS/chapter-002.xhtml")!.async("string");
    expect(ch2).toContain("&lt;later&gt; &amp; more.");
    const ch1 = await zip.file("OEBPS/chapter-001.xhtml")!.async("string");
    expect(ch1).toContain('<p class="scene">');
    expect(ch1).toContain("<strong>slowly</strong>");
    expect(ch1).toContain('<p class="chapter-label">Chapter 1</p><h1>First</h1>');
  });
});

describe("Word", () => {
  it("contains the text, the page size and page numbers", async () => {
    const zip = await JSZip.loadAsync(await bookToDocx(makeBook()));
    const xml = await zip.file("word/document.xml")!.async("string");
    for (const text of ["The Lighthouse &amp; Co", "Chapter 1", "First", "slowly", "* * *", "Nobody had climbed in years.", "&lt;later&gt; &amp; more."]) {
      expect(xml).toContain(text);
    }
    expect(xml).toMatch(/<w:pgSz w:w="8391" w:h="11906"/); // A5: 14.8 × 21 cm
    const footers = names(zip).filter((n) => n.startsWith("word/footer"));
    expect(footers.length).toBeGreaterThan(0);
    expect(await zip.file(footers[0])!.async("string")).toContain("PAGE");
  });
});

describe("free pages", () => {
  const free = (id: string, title: string, sort: number, pageNumbers = true): DocMeta =>
    ({ ...doc(id, DocKind.Chapter, title, "b", sort), chapterType: ChapterType.FreePage, pageNumbers });
  const withPages = [...docs, free("ded", "Dedication", 1.5), free("part", "Part One", 2.5, false)];
  const pageContents = { ...contents, ded: rich("For whoever reads this."), part: rich("PART ONE") };
  const book = (opts = { titlePage: false, numberChapters: true }) =>
    collectBook(docs[0], withPages, pageContents, { ...DEFAULT_BOOK_FORMAT, page: PageSize.A5 }, opts, "en", "Chapter");

  it("aren't numbered as chapters, and keep their place", () => {
    expect(book().chapters.map((c) => [c.position, c.number, c.title, c.pageNumbers])).toEqual([
      [1, null, "Dedication", true], [2, 1, "First", true], [3, null, "Part One", false], [4, 2, "Second", true], [5, 3, "", true],
    ]);
  });

  it("Markdown: only their text, without a heading", () => {
    const md = bookToMarkdown(book());
    expect(md.startsWith("For whoever reads this.")).toBe(true);
    expect(md).not.toContain("## Dedication");
    expect(md).toContain("## Chapter 2: Second");
  });

  it("EPUB: a page of their own, in the table of contents by their name", async () => {
    const zip = await JSZip.loadAsync(await bookToEpub(book(), "test-id"));
    const page = await zip.file("OEBPS/page-003.xhtml")!.async("string");
    expect(page).toContain("PART ONE");
    expect(page).not.toContain("chapter-head");
    expect(await zip.file("OEBPS/nav.xhtml")!.async("string")).toContain(">Part One</a>");
    expect(names(zip)).toContain("OEBPS/chapter-004.xhtml");
  });

  it("Word: the page without its number goes in a section with an empty footer", async () => {
    const zip = await JSZip.loadAsync(await bookToDocx(book()));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml.match(/<w:sectPr/g)?.length).toBe(3); // numbered, without numbers, numbered again
    expect(xml.match(/w:start="1"/g)?.length).toBe(1); // the numbering goes on
    const footers = await Promise.all(names(zip).filter((n) => /^word\/footer\d+\.xml$/.test(n)).map((n) => zip.file(n)!.async("string")));
    expect(footers.some((f) => f.includes("PAGE"))).toBe(true);
    expect(footers.some((f) => !f.includes("PAGE"))).toBe(true);
  });
});

const names = (zip: JSZip) => Object.keys(zip.files);
