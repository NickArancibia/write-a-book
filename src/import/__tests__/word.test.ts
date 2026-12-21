// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import type { JSONContent } from "@tiptap/core";
import { getSchema } from "@tiptap/core";
import { DEFAULT_BOOK_FORMAT } from "../../editor/bookFormat";
import { schemaExtensions } from "../../editor/extensions";
import type { ExportBook } from "../../export/book";
import { bookToDocx } from "../../export/docx";
import { bestSplit, splitBook, splitOptions } from "../bookSections";
import { readDocx } from "../docx";

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const STYLES = `<w:styles ${NS}>
  <w:style w:styleId="Ttulo"><w:name w:val="Title"/></w:style>
  <w:style w:styleId="Ttulo1"><w:name w:val="heading 1"/><w:rPr><w:b/></w:rPr></w:style>
  <w:style w:styleId="Ttulo2"><w:name w:val="heading 2"/></w:style>
  <w:style w:styleId="Mine"><w:name w:val="My chapter"/><w:basedOn w:val="Ttulo1"/><w:pPr><w:jc w:val="center"/></w:pPr></w:style>
  <w:style w:styleId="TDC1"><w:name w:val="toc 1"/></w:style>
  <w:style w:styleId="Thought"><w:name w:val="Thought"/><w:rPr><w:i/></w:rPr></w:style>
</w:styles>`;
const NUMBERING = `<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="3"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

const word = async (body: string) => {
  const zip = new JSZip();
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document ${NS}><w:body>${body}</w:body></w:document>`);
  zip.file("word/styles.xml", STYLES);
  zip.file("word/numbering.xml", NUMBERING);
  return readDocx(await zip.generateAsync({ type: "uint8array" }));
};
const run = (text: string, rPr = "") => `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (inner: string, style = "", pPr = "") => `<w:p><w:pPr>${style && `<w:pStyle w:val="${style}"/>`}${pPr}</w:pPr>${inner && (inner.startsWith("<") ? inner : run(inner))}</w:p>`;
const PAGE = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
const texts = (doc: JSONContent | null): string[] => (doc?.content ?? []).map((n) => `${n.type}:${JSON.stringify(n.content ?? "").match(/"text":"([^"]*)"/g)?.map((m) => m.slice(8, -1)).join("|") ?? ""}`);

describe("readDocx", () => {
  it("reads emphasis from runs and styles, joining the pieces Word cuts", async () => {
    const { paragraphs: [a] } = await word(p(run("\tOne ") + run("two ") + run("three", "<w:b/><w:i/>") + run(" four", '<w:rStyle w:val="Thought"/>') + run(" five", '<w:rStyle w:val="Thought"/><w:i w:val="0"/>')));
    expect(a.content).toEqual([
      { type: "text", text: "One two " },
      { type: "text", text: "three", marks: [{ type: "bold" }, { type: "italic" }] },
      { type: "text", text: " four", marks: [{ type: "italic" }] },
      { type: "text", text: " five" },
    ]);
  });

  it("finds headings by style (also inherited) or outline level, and alignment", async () => {
    const { paragraphs } = await word(p("A", "Ttulo1") + p("B", "Mine") + p("C", "", '<w:outlineLvl w:val="1"/>') + p("D", "", '<w:outlineLvl w:val="9"/><w:jc w:val="end"/>'));
    expect(paragraphs.map((x) => [x.level, x.align])).toEqual([[1, null], [1, "center"], [2, null], [null, "right"]]);
    expect(paragraphs[0].content).toEqual([{ type: "text", text: "A" }]);
  });

  it("leaves out deleted text and the table of contents; counts what can't come", async () => {
    const doc = await word(
      p("Chapter 1 ... 3", "TDC1")
      + p(`${run("kept")}<w:del><w:r><w:delText> gone</w:delText></w:r></w:del><w:ins>${run(" added")}</w:ins><w:hyperlink>${run(" link")}</w:hyperlink><w:r><w:footnoteReference w:id="2"/></w:r><w:r><w:drawing/></w:r>`)
      + `<w:tbl><w:tr><w:tc>${p("cell")}</w:tc></w:tr></w:tbl>`,
    );
    expect(doc.paragraphs.map((x) => x.text)).toEqual(["kept added link", "cell"]);
    expect([doc.footnotes, doc.images]).toEqual([1, 1]);
  });

  it("page breaks, wherever they are, mark the next paragraph", async () => {
    const { paragraphs } = await word(p("a") + PAGE + p("b") + p(`${run("c")}<w:r><w:br w:type="page"/></w:r>`) + p("d") + p("e", "", "<w:pageBreakBefore/>") + p("f", "", "<w:sectPr/>") + p("g"));
    expect(paragraphs.map((x) => x.text + (x.pageBreak ? "!" : ""))).toEqual(["a", "b!", "c", "d!", "e!", "f", "g!"]);
  });

  it("rejects what isn't a Word document", async () => {
    await expect(readDocx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).rejects.toThrow();
    const zip = new JSZip();
    zip.file("other.txt", "x");
    await expect(readDocx(await zip.generateAsync({ type: "uint8array" }))).rejects.toThrow();
  });
});

describe("chapters", () => {
  const summary = (doc: Awaited<ReturnType<typeof word>>, mode = bestSplit(doc)) => {
    const book = splitBook(doc, mode);
    return { mode, title: book.title, sections: book.sections.map((s) => `${s.free ? "free " : ""}${s.title}(${s.words})`) };
  };

  it("by headings, with the title page apart and a free page for each page before the first one", async () => {
    const doc = await word(p("My Book", "Ttulo") + PAGE + p("For someone") + p("One", "Ttulo1") + p("a b c") + p("Inside", "Ttulo2") + p("d") + p("Two", "Ttulo1") + p("e"));
    expect(summary(doc)).toEqual({ mode: "h1", title: "My Book", sections: ["free (2)", "One(5)", "Two(1)"] });
    expect(texts(splitBook(doc, "h1").sections[1].doc)).toEqual(["paragraph:a b c", "heading:Inside", "paragraph:d"]);
  });

  it("parts with chapters inside: the parts are free pages", async () => {
    const doc = await word(p("Part I", "Ttulo1") + p("One", "Ttulo2") + p("a") + p("Two", "Ttulo2") + p("b") + p("Part II", "Ttulo1") + p("Three", "Ttulo2") + p("c"));
    expect(summary(doc)).toEqual({ mode: "h2", title: "", sections: ["free Part I(2)", "One(1)", "Two(1)", "free Part II(2)", "Three(1)"] });
  });

  it("a single heading above all the others is the book's title", async () => {
    const doc = await word(p("The Book", "Ttulo1") + p("One", "Ttulo2") + p("a") + p("Two", "Ttulo2") + p("b"));
    expect(summary(doc)).toEqual({ mode: "h2", title: "The Book", sections: ["One(1)", "Two(1)"] });
    const dedicated = await word(p("The Book", "Ttulo1") + p("For you") + p("One", "Ttulo2") + p("a") + p("Two", "Ttulo2") + p("b"));
    expect(summary(dedicated)).toEqual({ mode: "h2", title: "The Book", sections: ["free (2)", "One(1)", "Two(1)"] });
    const prologue = await word(p("Prologue", "Ttulo1") + p("x") + p("One", "Ttulo2") + p("a") + p("Two", "Ttulo2") + p("b"));
    expect(summary(prologue)).toMatchObject({ title: "", sections: ["free Prologue(2)", "One(1)", "Two(1)"] });
  });

  it("without headings, by the lines that say it (and not any sentence that starts alike)", async () => {
    const doc = await word(p("Prólogo") + p("x") + p("PRIMERA PARTE") + p("Capítulo 1") + p("Parte de la noche la pasó despierta.") + p("CAPÍTULO DOS: El puerto") + p("y"));
    expect(summary(doc)).toEqual({ mode: "lines", title: "", sections: ["Prólogo(1)", "free PRIMERA PARTE(2)", "Capítulo 1(7)", "CAPÍTULO DOS: El puerto(1)"] });
    expect(splitOptions(doc)).toEqual([{ mode: "lines", count: 3 }, { mode: "none", count: 1 }]);
  });

  it("number and title on two headings make one", async () => {
    const doc = await word(p("Chapter 1", "Ttulo1") + p("The Harbor", "Ttulo1") + p("a") + p("Chapter 2", "Ttulo1") + p("The Tower", "Ttulo1") + p("b"));
    expect(summary(doc).sections).toEqual(["Chapter 1: The Harbor(1)", "Chapter 2: The Tower(1)"]);
  });

  it("by page breaks, or everything together", async () => {
    const doc = await word(p("a") + PAGE + p("b c"));
    expect(summary(doc)).toEqual({ mode: "none", title: "", sections: ["(3)"] });
    expect(summary(doc, "pages").sections).toEqual(["(1)", "(2)"]);
  });

  it("empty lines: spacing between every paragraph goes away, a pause stays; scene breaks and lists are the editor's", async () => {
    const blank = p("");
    const spaced = await word(p("a") + blank + p("b") + blank + p("c") + blank + blank + p("d"));
    expect(texts(splitBook(spaced, "none").sections[0].doc)).toEqual(["paragraph:a", "paragraph:b", "paragraph:c", "paragraph:", "paragraph:d"]);
    const bullet = '<w:numPr><w:numId w:val="3"/></w:numPr>';
    const other = await word(p("a") + p("b") + p("c") + blank + p("d") + p("e") + blank + p("* * *") + blank + p("f") + p("g", "", bullet) + p("h", "", bullet));
    const { doc } = splitBook(other, "none").sections[0];
    expect(texts(doc)).toEqual(["paragraph:a", "paragraph:b", "paragraph:c", "paragraph:", "paragraph:d", "paragraph:e", "horizontalRule:", "paragraph:f", "bulletList:g|h"]);
    getSchema(schemaExtensions).nodeFromJSON(doc!).check();
  });

  it("reads back a book exported by the app", async () => {
    const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
    const book: ExportBook = {
      title: "The Lighthouse", lang: "en", chapterWord: "Chapter", format: DEFAULT_BOOK_FORMAT, options: { titlePage: true, numberChapters: true },
      chapters: [
        { number: 1, position: 1, title: "First", pageNumbers: true, doc: { type: "doc", content: [para("One."), { type: "horizontalRule" }, para("Two.")] } },
        { number: 2, position: 2, title: "Second", pageNumbers: true, doc: { type: "doc", content: [para("Three.")] } },
      ],
    };
    const doc = await readDocx(await bookToDocx(book));
    const again = splitBook(doc, bestSplit(doc));
    expect(again.title).toBe("The Lighthouse");
    expect(again.sections.map((s) => s.title)).toEqual(["First", "Second"]);
    expect(texts(again.sections[0].doc)).toEqual(["paragraph:One.", "horizontalRule:", "paragraph:Two."]);
  });
});
