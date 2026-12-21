import type { JSONContent } from "@tiptap/core";
import JSZip from "jszip";

/**
 * Reads a Word document (.docx, also what Google Docs downloads) as a list of paragraphs in the editor's format.
 * Only what makes sense in a book is kept: headings, emphasis, alignment, lists and breaks. Fonts, sizes and colors are
 * left out on purpose (the book's own format applies), as are deleted text and the table of contents.
 */
export interface WordParagraph {
  /** Text and emphasis of the paragraph, as the editor's inline content */
  content: JSONContent[];
  text: string;
  /** 1–9 if it's a heading */
  level: number | null;
  /** The document's title or subtitle, by its style */
  isTitle: boolean;
  /** Starts a new page */
  pageBreak: boolean;
  align: "center" | "right" | null;
  list: "bullet" | "ordered" | null;
}

export interface WordDocument {
  paragraphs: WordParagraph[];
  /** What can't be brought in */
  footnotes: number;
  images: number;
}

/* ---------- XML helpers ---------- */

const children = (el: Element | null | undefined, name?: string): Element[] =>
  Array.from(el?.children ?? []).filter((c) => !name || c.localName === name);
const child = (el: Element | null | undefined, name: string): Element | undefined => children(el, name)[0];
const val = (el: Element | undefined): string | null => el?.getAttribute("w:val") ?? null;
/** On/off property: undefined = not said */
const flag = (el: Element | undefined): boolean | undefined =>
  el ? !["0", "false", "none", "off"].includes(val(el) ?? "") : undefined;

async function readXml(zip: JSZip, find: RegExp): Promise<Element | null> {
  const file = zip.file(find)[0];
  if (!file) return null;
  return new DOMParser().parseFromString(await file.async("string"), "application/xml").documentElement;
}

/* ---------- Styles and lists ---------- */

interface Emphasis { bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean }
const EMPHASIS = ["bold", "italic", "underline", "strike"] as const;

interface Style extends Emphasis {
  name: string;
  level?: number | null;
  align?: string | null;
  pageBreak?: boolean;
  numId?: string | null;
}

/** Keeps `base` where `own` says nothing. */
function over<T extends object>(base: T, own: Partial<T>): T {
  const out = { ...base };
  for (const [k, v] of Object.entries(own)) if (v !== undefined && v !== null) Object.assign(out, { [k]: v });
  return out;
}

const emphasisOf = (rPr: Element | undefined): Emphasis => ({
  bold: flag(child(rPr, "b")), italic: flag(child(rPr, "i")), underline: flag(child(rPr, "u")), strike: flag(child(rPr, "strike")),
});

/** Only the emphasis of a style. */
const onlyEmphasis = ({ bold, italic, underline, strike }: Emphasis): Emphasis => ({ bold, italic, underline, strike });

function paragraphProps(pPr: Element | undefined): Omit<Style, "name"> {
  const outline = val(child(pPr, "outlineLvl"));
  return {
    level: outline === null ? undefined : Number(outline) < 9 ? Number(outline) + 1 : undefined,
    align: val(child(pPr, "jc")) ?? undefined,
    pageBreak: flag(child(pPr, "pageBreakBefore")),
    numId: val(child(child(pPr, "numPr"), "numId")) ?? undefined,
  };
}

/** Styles by id, each with what it inherits. Their names are the same whatever the language of Word. */
function readStyles(root: Element | null): (id: string | null) => Style {
  const raw = new Map(children(root, "style").map((el) => [el.getAttribute("w:styleId") ?? "", el]));
  const done = new Map<string, Style>();
  const none: Style = { name: "" };
  const resolve = (id: string | null): Style => {
    const el = id === null ? undefined : raw.get(id);
    if (!el) return none;
    const ready = done.get(id!);
    if (ready) return ready;
    done.set(id!, none); // a style based on itself
    const name = (val(child(el, "name")) ?? "").toLowerCase();
    const heading = /^heading ([1-9])$/.exec(name);
    const style = over(resolve(val(child(el, "basedOn"))), {
      ...paragraphProps(child(el, "pPr")), ...emphasisOf(child(el, "rPr")), name, ...(heading ? { level: Number(heading[1]) } : {}),
    });
    done.set(id!, style);
    return style;
  };
  return resolve;
}

/** Whether each list (by its id) has bullets or numbers. */
function readLists(root: Element | null): (numId: string | null | undefined) => WordParagraph["list"] {
  const formats = new Map(children(root, "abstractNum").map((a) => [a.getAttribute("w:abstractNumId"), val(child(child(a, "lvl"), "numFmt"))]));
  const lists = new Map(children(root, "num").map((n) => [n.getAttribute("w:numId"), formats.get(val(child(n, "abstractNumId")))]));
  return (numId) => {
    const format = numId ? lists.get(numId) : undefined;
    return !format || format === "none" ? null : format === "bullet" ? "bullet" : "ordered";
  };
}

/* ---------- Text ---------- */

const sameMarks = (a: JSONContent, b: JSONContent) => JSON.stringify(a.marks ?? []) === JSON.stringify(b.marks ?? []);

/** Adds text, together with the previous one if it looks the same (Word cuts sentences into many pieces). */
function addText(out: JSONContent[], text: string, marks: { type: string }[]) {
  if (!text) return;
  const node: JSONContent = { type: "text", text, ...(marks.length ? { marks } : {}) };
  const last = out[out.length - 1];
  if (last?.type === "text" && sameMarks(last, node)) last.text += text;
  else out.push(node);
}

/** Without the spaces and tabs used to indent by hand (the book has its own indentation), nor line breaks at the ends. */
function trimmed(content: JSONContent[]): JSONContent[] {
  const out = content.map((n) => (n.type === "text" ? { ...n, text: n.text!.replace(/\t/g, " ") } : n));
  while (out.length) {
    const first = out[0];
    if (first.type === "text") first.text = first.text!.trimStart();
    if (first.type === "text" && first.text) break;
    out.shift();
  }
  while (out.length) {
    const last = out[out.length - 1];
    if (last.type === "text") last.text = last.text!.trimEnd();
    if (last.type === "text" && last.text) break;
    out.pop();
  }
  return out;
}

const plain = (content: JSONContent[]) => content.map((n) => (n.type === "text" ? n.text : " ")).join("").replace(/\s+/g, " ").trim();

/* ---------- The document ---------- */

/** Styles of the title page; "book title" is the one this app exports with */
const TITLE_STYLES = new Set(["title", "subtitle", "book title"]);
/** The table of contents, and the "Chapter 1" this app writes above the title when exporting (it numbers them itself) */
const SKIPPED_STYLES = /^(toc \d|toc heading|chapter label)$/;
/** Deleted or moved-away text (tracked changes), and a second version of drawings for old programs */
const SKIPPED = new Set(["del", "moveFrom", "AlternateContent", "sectPr"]);

export async function readDocx(data: ArrayBuffer | Uint8Array): Promise<WordDocument> {
  const zip = await JSZip.loadAsync(data);
  const root = await readXml(zip, /^word\/document\d*\.xml$/);
  const body = child(root, "body");
  if (!body) throw new Error("Not a Word document");
  const styleOf = readStyles(await readXml(zip, /^word\/styles\d*\.xml$/));
  const listOf = readLists(await readXml(zip, /^word\/numbering\d*\.xml$/));

  const out: WordDocument = { paragraphs: [], footnotes: 0, images: 0 };
  /** The next paragraph starts a page */
  let newPage = false;

  const readParagraph = (p: Element) => {
    const pPr = child(p, "pPr");
    const style = styleOf(val(child(pPr, "pStyle")));
    const props = over(style, paragraphProps(pPr));
    const content: JSONContent[] = [];
    let breakBefore = newPage || !!props.pageBreak;
    newPage = false;

    const readRun = (r: Element) => {
      const rPr = child(r, "rPr");
      const emphasis = over(over(onlyEmphasis(style), onlyEmphasis(styleOf(val(child(rPr, "rStyle"))))), emphasisOf(rPr));
      // A heading already has its own look
      const marks = EMPHASIS.filter((m) => emphasis[m] && !(m === "bold" && props.level)).map((type) => ({ type }));
      for (const el of children(r)) {
        switch (el.localName) {
          case "t": addText(content, el.textContent ?? "", marks); break;
          case "tab": addText(content, "\t", marks); break;
          case "noBreakHyphen": addText(content, "‑", marks); break;
          case "cr": content.push({ type: "hardBreak" }); break;
          case "br":
            if (el.getAttribute("w:type") !== "page") { if (el.getAttribute("w:type") !== "column") content.push({ type: "hardBreak" }); }
            else if (trimmed(content).length) newPage = true;
            else breakBefore = true;
            break;
          case "footnoteReference": case "endnoteReference": out.footnotes++; break;
          case "drawing": case "pict": case "AlternateContent": out.images++; break;
        }
      }
    };
    const walk = (el: Element) => {
      for (const c of children(el)) {
        if (c.localName === "r") readRun(c);
        else if (c.localName !== "pPr" && !SKIPPED.has(c.localName)) walk(c); // links, insertions, fields…
      }
    };
    walk(p);
    if (child(pPr, "sectPr")) newPage = true;

    if (SKIPPED_STYLES.test(style.name)) { newPage ||= breakBefore; return; }
    const clean = trimmed(content);
    // A paragraph that was only there for its page break
    if (!clean.length && (breakBefore || newPage)) { newPage = true; return; }
    out.paragraphs.push({
      content: clean,
      text: plain(clean),
      level: clean.length ? props.level ?? null : null,
      isTitle: TITLE_STYLES.has(style.name),
      pageBreak: breakBefore,
      align: props.align === "center" ? "center" : props.align === "right" || props.align === "end" ? "right" : null,
      list: props.level ? null : listOf(props.numId),
    });
  };

  const walkBlocks = (el: Element) => {
    for (const c of children(el)) {
      if (c.localName === "p") readParagraph(c);
      else if (!SKIPPED.has(c.localName)) walkBlocks(c); // tables and content controls: their paragraphs, in order
    }
  };
  walkBlocks(body);
  return out;
}
