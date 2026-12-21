import type { JSONContent } from "@tiptap/core";
import {
  AlignmentType, Document, Footer, HeadingLevel, LevelFormat, LineRuleType, Packer, PageNumber, Paragraph,
  ShadingType, TextRun, type IParagraphOptions, type ISectionOptions,
} from "docx";
import { PAGE_SIZES } from "../editor/bookFormat";
import { fontByCss, fontById } from "../editor/fonts";
import { hex6, onWhite, parseColor } from "../lib/color";
import { PX_TO_PT, chapterHeading, type ExportBook } from "./book";

type Mark = NonNullable<JSONContent["marks"]>[number];

const TWIPS_PER_CM = 566.93;
const twips = (cm: number) => Math.round(cm * TWIPS_PER_CM);

const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED,
};

/** Font family for Word: the static name of a writing font, or the first family of any other CSS value. */
const familyOf = (css: unknown) => {
  const s = String(css ?? "");
  return fontByCss(s)?.family ?? s.split(",")[0].replace(/["']/g, "").replace(/ Variable$/, "").trim();
};

/**
 * The book as a Word document: same page size and margins as the page view, the book's font, size, line
 * height, indentation and paragraph spacing, chapter titles as "Heading 1" (so Word can build a table of
 * contents) and page numbers in the footer.
 */
/** A font family to embed in the document (TrueType bytes of each face). */
export interface EmbeddedFont { name: string; regular: Uint8Array; bold: Uint8Array; italic: Uint8Array; boldItalic: Uint8Array }

export async function bookToDocx(book: ExportBook, fonts: EmbeddedFont[] = []): Promise<Uint8Array> {
  const f = book.format;
  const sizePt = f.size * PX_TO_PT;
  const halfPoints = (pt: number) => Math.round(pt * 2);
  const emTwips = (em: number) => Math.round(em * sizePt * 20);
  const font = fontById(f.font).family;
  const page = PAGE_SIZES[f.page];

  const runs = (nodes: JSONContent[] = [], extra: { italics?: boolean } = {}): TextRun[] => nodes.flatMap((n) => {
    if (n.type === "hardBreak") return [new TextRun({ break: 1 })];
    if (n.type !== "text") return [];
    const marks = (n.marks ?? []) as Mark[];
    const has = (t: string) => marks.find((m) => m.type === t);
    const ts = has("textStyle")?.attrs ?? {};
    const color = parseColor(ts.color as string | undefined);
    const hl = parseColor(has("highlight")?.attrs?.color as string | undefined) ?? (has("highlight") ? parseColor("#fff3a0") : null);
    const px = parseFloat(String(ts.fontSize ?? ""));
    return [new TextRun({
      text: n.text ?? "",
      bold: !!has("bold"),
      italics: !!has("italic") || extra.italics,
      underline: has("underline") ? {} : undefined,
      strike: !!has("strike"),
      font: ts.fontFamily ? familyOf(ts.fontFamily) : has("code") ? "Courier Prime" : undefined,
      size: Number.isFinite(px) && px > 0 ? halfPoints(px * PX_TO_PT) : undefined,
      color: color ? hex6(onWhite(color)) : undefined,
      shading: hl ? { type: ShadingType.CLEAR, fill: hex6(onWhite(hl)), color: "auto" } : undefined,
    })];
  });

  /**
   * Paragraphs of a chapter's text. `indentNext` is false right after a heading, a scene break or a list.
   * `pageBreak`: the first paragraph starts a new page (a free page, which has no heading to do it).
   */
  const blocks = (doc: JSONContent | null, pageBreak = false): Paragraph[] => {
    const out: Paragraph[] = [];
    const add = (opts: IParagraphOptions) => out.push(new Paragraph(pageBreak && out.length === 0 ? { ...opts, pageBreakBefore: true } : opts));
    let indentNext = false;
    let listInstance = 0;
    const walk = (n: JSONContent, ctx: { quote?: boolean; list?: { ref: string; level: number; instance: number } } = {}) => {
      const align = ALIGN[String(n.attrs?.textAlign ?? "")];
      switch (n.type) {
        case "paragraph": {
          const opts: IParagraphOptions = {
            children: runs(n.content, { italics: ctx.quote }),
            alignment: align ?? (f.justify ? AlignmentType.JUSTIFIED : AlignmentType.LEFT),
          };
          if (ctx.list) {
            add({ ...opts, numbering: { reference: ctx.list.ref, level: ctx.list.level, instance: ctx.list.instance } });
          } else {
            add({
              ...opts,
              indent: { firstLine: indentNext && !ctx.quote ? emTwips(f.indent) : 0, left: ctx.quote ? 720 : undefined },
              spacing: { before: indentNext ? emTwips(f.spacing) : 0 },
            });
          }
          indentNext = !ctx.list;
          return;
        }
        case "heading": {
          const level = Number(n.attrs?.level ?? 1);
          add({
            children: runs(n.content), alignment: align,
            heading: level === 1 ? HeadingLevel.HEADING_2 : level === 2 ? HeadingLevel.HEADING_3 : HeadingLevel.HEADING_4,
          });
          indentNext = false;
          return;
        }
        case "horizontalRule":
          add({ alignment: AlignmentType.CENTER, spacing: { before: emTwips(0.9), after: emTwips(0.9) }, children: [new TextRun("* * *")] });
          indentNext = false;
          return;
        case "blockquote":
          indentNext = false;
          (n.content ?? []).forEach((c) => walk(c, { ...ctx, quote: true }));
          indentNext = false;
          return;
        case "bulletList":
        case "orderedList": {
          const ref = n.type === "bulletList" ? "bullets" : "numbers";
          const level = ctx.list ? Math.min(ctx.list.level + 1, 2) : 0;
          const instance = ctx.list?.instance ?? ++listInstance;
          for (const li of n.content ?? []) for (const c of li.content ?? []) walk(c, { ...ctx, list: { ref, level, instance } });
          indentNext = false;
          return;
        }
        default:
          (n.content ?? []).forEach((c) => walk(c, ctx));
      }
    };
    (doc?.content ?? []).forEach((n) => walk(n));
    if (out.length === 0 && pageBreak) add({ children: [] });
    return out;
  };

  const pageProps = {
    size: { width: twips(page.width), height: twips(page.height) },
    margin: { top: twips(page.margin[0]), right: twips(page.margin[1]), bottom: twips(page.margin[2]), left: twips(page.margin[3]) },
  };
  const footer = new Footer({
    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: halfPoints(sizePt * 0.8) })] })],
  });
  // A section without a footer of its own would repeat the previous one's: pages without their number get an empty one
  const noFooter = new Footer({ children: [] });

  // A new section (which starts a new page) wherever the page numbers are hidden or shown again; the numbering goes on
  const groups: { numbers: boolean; children: Paragraph[] }[] = [];
  for (const ch of book.chapters) {
    const fresh = groups.length === 0 || groups[groups.length - 1].numbers !== ch.pageNumbers;
    if (fresh) groups.push({ numbers: ch.pageNumbers, children: [] });
    const body = groups[groups.length - 1].children;
    const breakBefore = !fresh;
    const head = chapterHeading(book, ch);
    if (!head) {
      body.push(...blocks(ch.doc, breakBefore));
      continue;
    }
    const { label, title } = head;
    if (label) body.push(new Paragraph({ style: "ChapterLabel", pageBreakBefore: breakBefore, children: [new TextRun(label)] }));
    if (title) body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: breakBefore && !label, children: [new TextRun(title)] }));
    if (!label && !title && breakBefore) body.push(new Paragraph({ pageBreakBefore: true, children: [] }));
    body.push(...blocks(ch.doc));
  }

  const sections: ISectionOptions[] = [];
  if (book.options.titlePage) {
    sections.push({
      properties: { page: pageProps },
      children: [new Paragraph({ style: "BookTitle", spacing: { before: twips(page.height * 0.28) }, children: [new TextRun(book.title)] })],
    });
  }
  if (groups.length === 0) groups.push({ numbers: true, children: [] });
  groups.forEach((g, i) => sections.push({
    properties: { page: { ...pageProps, pageNumbers: i === 0 ? { start: 1 } : undefined } },
    footers: { default: g.numbers ? footer : noFooter },
    children: g.children.length ? g.children : [new Paragraph({ children: [] })],
  }));

  const level = (lvl: number, format: (typeof LevelFormat)[keyof typeof LevelFormat], text: string) => ({
    level: lvl, format, text, alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720 * (lvl + 1), hanging: 360 } } },
  });
  const doc = new Document({
    title: book.title,
    // Embedded so the book looks the same on computers that don't have its fonts (Word accepts TrueType)
    fonts: fonts.map((f) => ({ name: f.name, data: f.regular as Buffer, bold: f.bold as Buffer, italic: f.italic as Buffer, boldItalic: f.boldItalic as Buffer })),
    styles: {
      default: {
        document: {
          run: { font, size: halfPoints(sizePt) },
          paragraph: { spacing: { line: Math.round(240 * f.lineHeight), lineRule: LineRuleType.AUTO } },
        },
        heading1: { run: { font, size: halfPoints(sizePt * 1.7), bold: false }, paragraph: { alignment: AlignmentType.CENTER, spacing: { before: emTwips(4), after: emTwips(2) } } },
        heading2: { run: { font, size: halfPoints(sizePt * 1.4), bold: true }, paragraph: { spacing: { before: emTwips(1.2), after: emTwips(0.4) } } },
        heading3: { run: { font, size: halfPoints(sizePt * 1.2), bold: true }, paragraph: { spacing: { before: emTwips(1), after: emTwips(0.3) } } },
        heading4: { run: { font, size: halfPoints(sizePt), bold: true }, paragraph: { spacing: { before: emTwips(1), after: emTwips(0.3) } } },
      },
      paragraphStyles: [
        { id: "ChapterLabel", name: "Chapter label", basedOn: "Normal", next: "Normal", run: { size: halfPoints(sizePt * 0.85), allCaps: true, characterSpacing: 40 },
          paragraph: { alignment: AlignmentType.CENTER, spacing: { before: emTwips(4), after: emTwips(0.5) } } },
        { id: "BookTitle", name: "Book title", basedOn: "Normal", run: { size: halfPoints(sizePt * 2.4) }, paragraph: { alignment: AlignmentType.CENTER } },
      ],
    },
    numbering: {
      config: [
        { reference: "bullets", levels: [level(0, LevelFormat.BULLET, "•"), level(1, LevelFormat.BULLET, "◦"), level(2, LevelFormat.BULLET, "▪")] },
        { reference: "numbers", levels: [level(0, LevelFormat.DECIMAL, "%1."), level(1, LevelFormat.LOWER_LETTER, "%2."), level(2, LevelFormat.LOWER_ROMAN, "%3.")] },
      ],
    },
    sections,
  });
  return new Uint8Array(await (await Packer.toBlob(doc)).arrayBuffer());
}
