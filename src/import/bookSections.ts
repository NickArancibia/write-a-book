import type { JSONContent } from "@tiptap/core";
import { countWords } from "../editor/words";
import { docText } from "../lib/richText";
import type { WordDocument, WordParagraph } from "./docx";

/**
 * Turns the paragraphs of a Word document into the chapters of a book. Where each one starts depends on how the
 * document was written: with heading styles, with lines like "Chapter 3", or just with page breaks.
 */

/** How to tell where a chapter starts: "h1"… "h9" = headings of that level. */
export type SplitMode = `h${number}` | "lines" | "pages" | "none";

export interface BookSection {
  /** "" = a chapter without a title */
  title: string;
  /** Not a chapter: "Part I", a dedication, whatever comes before the first chapter */
  free: boolean;
  /** Before the first chapter (it has no title of its own) */
  opening: boolean;
  doc: JSONContent | null;
  words: number;
}

export interface ImportedBook {
  /** The book's title, if the document says it */
  title: string;
  sections: BookSection[];
}

/* ---------- Where chapters start ---------- */

const MAX_TITLE = 80;
const NUMBER = String.raw`(?:\d+|[ivxlc]+|un[oa]?|primer[oa]?|dos|segund[oa]|tres|tercer[oa]?|cuatro|cuart[oa]|cinco|quint[oa]|seis|sext[oa]|siete|s[ée]ptim[oa]|ocho|octav[oa]|nueve|noven[oa]|diez|d[ée]cim[oa]|final|one|first|two|second|three|third|four|fourth|five|fifth|six|sixth|seven|seventh|eight|eighth|nine|ninth|ten|tenth|last)(?![\p{L}\p{N}])`;
const CHAPTER_LINE = /^(?:cap[íi]tulo|chapter)\s+[\p{L}\p{N}]/iu;
const PART_LINE = new RegExp(String.raw`^(?:(?:parte|part|libro|book)\s+${NUMBER}|${NUMBER}\s+(?:parte|part)(?!\p{L}))`, "iu");
const EDGE_LINE = /^(?:pr[óo]logo|ep[íi]logo|prologue|epilogue|prefacio|preface|introducci[óo]n|introduction|interludio|interlude)\s*(?:$|[:.—–-])/iu;
/** "Chapter 3", "3", "III": says nothing on its own, the title may be on the next line */
const ONLY_NUMBER = /^(?:(?:cap[íi]tulo|chapter)\s+\S+|\d+|[IVXLC]+)\.?$/iu;

const isShort = (p: WordParagraph) => p.text.length > 0 && p.text.length <= MAX_TITLE;
const isChapterLine = (p: WordParagraph) => isShort(p) && !/[,;]$/.test(p.text) && (CHAPTER_LINE.test(p.text) || EDGE_LINE.test(p.text));
const isPartLine = (p: WordParagraph) => isShort(p) && !/[,;]$/.test(p.text) && PART_LINE.test(p.text);

type Start = "chapter" | "group" | null;

/** What starts at each paragraph: a chapter, something that groups chapters (a part), or nothing. */
function startsOf({ paragraphs }: WordDocument, mode: SplitMode): Start[] {
  if (mode === "none") return paragraphs.map(() => null);
  if (mode === "pages") return paragraphs.map((p, i) => (p.pageBreak || i === 0 ? "chapter" : null));
  if (mode === "lines") {
    const chapters = paragraphs.some(isChapterLine);
    return paragraphs.map((p) => (isChapterLine(p) ? "chapter" : isPartLine(p) ? (chapters ? "group" : "chapter") : null));
  }
  const level = Number(mode.slice(1));
  return paragraphs.map((p) => (p.level === null || p.level > level ? null : p.level === level ? "chapter" : "group"));
}

/** The ways this document can be split, with how many chapters each one gives. */
export function splitOptions(doc: WordDocument): { mode: SplitMode; count: number }[] {
  const levels = [...new Set(doc.paragraphs.map((p) => p.level).filter((l) => l !== null))].sort((a, b) => a - b);
  const modes: SplitMode[] = [...levels.map((l): SplitMode => `h${l}`), "lines", "pages"];
  return modes
    .map((mode) => ({ mode, count: startsOf(doc, mode).filter((s) => s === "chapter").length }))
    .filter(({ mode, count }) => count > (mode === "pages" ? 1 : 0))
    .concat({ mode: "none", count: 1 });
}

/** The way that looks right: the first headings that repeat, unless they only group others ("Part I" and its chapters). */
export function bestSplit(doc: WordDocument): SplitMode {
  const written = doc.paragraphs.filter((p) => p.text);
  const options = splitOptions(doc);
  const headings = options.filter((o) => o.mode.startsWith("h") && o.count > 1);
  for (const [i, { mode, count }] of headings.entries()) {
    const level = Number(mode.slice(1));
    const grouping = written.filter((p, j) => p.level === level && (written[j + 1]?.level ?? 0) > level).length;
    if (grouping < count / 2 || i === headings.length - 1) return mode;
  }
  return options.find((o) => o.mode === "lines" && o.count > 1)?.mode ?? "none";
}

/* ---------- The text of each one ---------- */

const SEPARATOR = /^(?:(?:\*\s*){1,5}|(?:#\s*){3}|(?:[-–—]\s*){3,}|(?:_\s*){3,}|(?:~\s*){1,3}|⁂|•)$/u;

/** A heading inside a chapter looks smaller than the chapter's title */
const innerLevel = (level: number, split: number) => Math.min(3, Math.max(2, level - split + 1));

/**
 * Empty paragraphs: if they're between every paragraph they were only there as spacing (the book has its own), and
 * just two or more in a row mean something. If not, each one is a pause the writer left.
 */
function withoutSpacing(list: WordParagraph[]): WordParagraph[] {
  const empty = list.filter((p) => !p.text).length;
  const spacing = empty > (list.length - empty) * 0.6;
  return list.filter((p, i) => {
    if (p.text) return true;
    const beside = (q: WordParagraph | undefined) => !q || SEPARATOR.test(q.text);
    if (beside(list[i - 1]) || beside(list[i + 1])) return false;
    // Of several in a row, only the first is left
    return !!list[i - 1].text && (!spacing || !list[i + 1].text);
  });
}

function toDoc(list: WordParagraph[], split: number): JSONContent | null {
  const content: JSONContent[] = [];
  const written = list.flatMap((p, i) => (p.text ? [i] : []));
  if (!written.length) return null;
  for (const p of withoutSpacing(list.slice(written[0], written[written.length - 1] + 1))) {
    const attrs = p.align ? { textAlign: p.align } : undefined;
    const paragraph: JSONContent = { type: "paragraph", ...(attrs ? { attrs } : {}), ...(p.content.length ? { content: p.content } : {}) };
    if (p.text && SEPARATOR.test(p.text)) content.push({ type: "horizontalRule" });
    else if (p.level) content.push({ type: "heading", attrs: { level: innerLevel(p.level, split), ...attrs }, content: p.content });
    else if (p.list) {
      const type = p.list === "bullet" ? "bulletList" : "orderedList";
      const item: JSONContent = { type: "listItem", content: [paragraph] };
      const last = content[content.length - 1];
      if (last?.type === type) last.content!.push(item);
      else content.push({ type, content: [item] });
    } else content.push(paragraph);
  }
  return { type: "doc", content };
}

/** Splits the document into the book's chapters and free pages. */
export function splitBook(doc: WordDocument, mode: SplitMode): ImportedBook {
  const level = mode.startsWith("h") ? Number(mode.slice(1)) : 1;
  const starts = startsOf(doc, mode);
  const parts: { start: Start; title: WordParagraph | null; body: WordParagraph[] }[] = [{ start: null, title: null, body: [] }];
  doc.paragraphs.forEach((p, i) => {
    if (!starts[i]) { parts[parts.length - 1].body.push(p); return; }
    // By pages, what's at the top is the chapter's title only if it was written as a heading
    const titled = mode !== "pages" || p.level !== null;
    parts.push({ start: starts[i], title: titled ? p : null, body: titled ? [] : [p] });
  });

  // The title page: its own styles, or a single heading above all the others
  const opening = parts.shift()!.body;
  const titleLine = opening.find((p) => p.isTitle && p.text);
  let title = titleLine?.text ?? "";
  const first = parts[0];
  if (!title && first?.start === "group" && !isChapterLine(first.title!) && !isPartLine(first.title!)
    && parts.filter((p) => p.start === "group" && p.title?.level === first.title?.level).length === 1) {
    title = first.title!.text;
    opening.push(...first.body); // what follows it (a dedication…) comes before the first chapter too
    parts.shift();
  }
  // What comes before the first chapter: a free page for each of its pages (dedication, epigraph…)
  const pages: WordParagraph[][] = [[]];
  for (const p of opening) {
    if (p.pageBreak && mode !== "none") pages.push([]);
    if (p !== titleLine) pages[pages.length - 1].push(p);
  }
  parts.unshift(...pages.map((body) => ({ start: null, title: null, body })));

  const sections: BookSection[] = [];
  for (const { start, title: heading, body } of parts) {
    const text = heading?.text ?? "";
    const own = toDoc(body, level);
    if (start === null && !own) continue;
    const last = sections[sections.length - 1];
    // "Chapter 3" on one line and its title on the next, both as headings
    if (start === "chapter" && last && !last.free && !last.doc && ONLY_NUMBER.test(last.title) && text && !ONLY_NUMBER.test(text)) {
      last.title = `${last.title.replace(/\.$/, "")}: ${text}`;
      last.doc = own;
      last.words = wordsIn(own);
      continue;
    }
    const free = start === "group" || (start === null && mode !== "none");
    // A free page has no title of its own on the page: it's part of its text
    const content = start === "group"
      ? { type: "doc", content: [{ type: "heading", attrs: { level: 1 }, content: heading!.content }, ...(own?.content ?? [])] }
      : own;
    sections.push({ title: text, free, opening: start === null && free, doc: content, words: wordsIn(content) });
  }
  return { title, sections };
}

const wordsIn = (doc: JSONContent | null) => countWords(docText(doc));
