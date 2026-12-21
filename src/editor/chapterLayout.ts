import { generateHTML, type JSONContent } from "@tiptap/core";
import { useEffect, useState } from "react";
import { withoutReminders } from "../lib/richText";
import { schemaExtensions } from "./extensions";
import { parseRich } from "./convert";
import { bookFormatStyle, pageGeometry, pageStyle, type BookFormat, type PageGeometry } from "./bookFormat";
import { htmlLang } from "../model/language";
import { fontById } from "./fonts";
import { paginate, type PageBreak } from "./paginate";

/**
 * A chapter laid out in pages without opening it in an editor: it's rendered off-screen with the same format,
 * page and page breaks. Used to count pages, for the reading view and for the PDF.
 */

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/**
 * A chapter's HTML: its heading (at the top of its first page, see `.chapter-head`) and its text.
 * The heading takes the same space with or without a label ("Chapter 1"), so the page numbers don't change.
 * A free page (`heading` false) is only its text.
 */
export function chapterHtml(doc: JSONContent | null, title: string, label = "", heading = true): string {
  const head = !heading ? "" : `<div class="chapter-head">${label ? `<div class="chapter-head__label">${escapeHtml(label)}</div>` : ""}`
    + `<div class="chapter-head__title">${escapeHtml(title)}</div></div>`;
  return head + (doc ? generateHTML(withoutReminders(doc), schemaExtensions) : "");
}

export interface MountedChapter {
  /** Off-screen container: the caller removes it when done */
  wrap: HTMLElement;
  body: HTMLElement;
  pages: number;
}

/** Renders a chapter off-screen, like the page view, with the page separators in place. */
export function mountChapter(
  html: string, format: BookFormat, prepare?: (wrap: HTMLElement, body: HTMLElement) => void, g: PageGeometry = pageGeometry(format.page),
): MountedChapter {
  const wrap = document.createElement("div");
  wrap.setAttribute("aria-hidden", "true");
  wrap.lang = htmlLang(format.language); // words are hyphenated by its rules
  Object.assign(wrap.style, { position: "absolute", left: "-100000px", top: "0", pointerEvents: "none" });
  for (const [k, v] of Object.entries({ ...bookFormatStyle(format), ...pageStyle(g) })) wrap.style.setProperty(k, String(v));
  const paged = document.createElement("div");
  paged.className = "paged";
  const body = document.createElement("div");
  body.className = "rich rich--manuscript tiptap ProseMirror";
  body.innerHTML = html;
  // An empty paragraph takes up a line in the editor (it has a line break inside); here it would collapse
  for (const p of Array.from(body.querySelectorAll("p:empty, h1:empty, h2:empty, h3:empty"))) p.append(document.createElement("br"));
  prepare?.(wrap, body);
  paged.append(body);
  wrap.append(paged);
  document.body.append(wrap);
  const { pages, breaks } = paginate(body, g);
  // Same separators the editor draws (see pagination.ts), last to first so earlier offsets stay valid
  for (const br of [...breaks].reverse()) insertGap(br);
  return { wrap, body, pages };
}

function insertGap(br: PageBreak) {
  if (br.kind === "block") {
    const el = document.createElement("div");
    el.className = "page-gap page-gap--block";
    el.style.height = `${br.height}px`;
    br.el.before(el);
    return;
  }
  const rest = br.node.splitText(br.offset);
  const el = document.createElement("span");
  el.className = "page-gap page-gap--inline";
  if (br.midWord) {
    const dash = document.createElement("span");
    dash.className = "page-gap__hyphen";
    dash.textContent = "‐";
    el.append(dash);
  }
  const space = document.createElement("span");
  space.className = "page-gap__space";
  space.style.height = `${br.height}px`;
  el.append(space);
  rest.before(el);
}

/* ---------- Cached layouts ---------- */

export interface ChapterText {
  id: string;
  title: string;
  /** Stored value (editor JSON) */
  content: string;
  /** Shown above the title ("Chapter 1") */
  label?: string;
  /** A free page: no heading */
  free?: boolean;
}

export interface ChapterLayout {
  pages: number;
  /** The whole chapter, with the page separators: page N starts at N × (page height + gap) */
  html: string;
  /** Characters of the chapter's text before each page (the same text can be found in other pages, see `pageAt`) */
  starts: number[];
}

/** Page that the character at `offset` is on. */
export function pageAt(starts: number[], offset: number): number {
  let page = 0;
  while (page + 1 < starts.length && starts[page + 1] <= offset) page++;
  return page;
}

function pageStarts(body: HTMLElement): number[] {
  const starts = [0];
  let chars = 0;
  const walk = (parent: Node) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node instanceof Text) chars += node.data.length;
      else if (node instanceof Element && node.classList.contains("page-gap")) starts.push(chars);
      else if (node instanceof Element && !node.classList.contains("chapter-head")) walk(node);
    }
  };
  walk(body);
  return starts;
}

/** By content (the long string, shared with the store) and then by everything else */
const cache = new Map<string, Map<string, ChapterLayout>>();
const CACHE_LIMIT = 600;
/** Versions kept of the same text (page sizes, letter sizes…) */
const VERSIONS_LIMIT = 6;

const formatKey = (f: BookFormat) => [f.font, f.size, f.lineHeight, f.indent, f.spacing, f.justify, f.page, htmlLang(f.language)].join("|");
const layoutKey = (c: ChapterText, format: BookFormat, g: PageGeometry) =>
  `${formatKey(format)}#${[g.width, g.height, g.top, g.right, g.bottom, g.left, g.gap].join("|")}#${c.free ? "free" : `${c.label ?? ""}#${c.title}`}`;

/** Reading one makes it the most recent: the ones in use are never dropped. */
function cached(c: ChapterText, format: BookFormat, g: PageGeometry): ChapterLayout | undefined {
  const byKey = cache.get(c.content);
  const key = layoutKey(c, format, g);
  const hit = byKey?.get(key);
  if (hit) { byKey!.delete(key); byKey!.set(key, hit); }
  return hit;
}

function layOut(c: ChapterText, format: BookFormat, g: PageGeometry) {
  const { wrap, body, pages } = mountChapter(chapterHtml(parseRich(c.content), c.title, c.label, !c.free), format, undefined, g);
  const layout: ChapterLayout = { pages, html: body.innerHTML, starts: pageStarts(body) };
  wrap.remove();
  if (cache.size >= CACHE_LIMIT) cache.clear();
  let byKey = cache.get(c.content);
  if (!byKey) cache.set(c.content, byKey = new Map());
  byKey.set(layoutKey(c, format, g), layout);
  if (byKey.size > VERSIONS_LIMIT) byKey.delete(byKey.keys().next().value!);
}

/** The text must be measured with its font loaded. */
function fontReady(format: BookFormat): Promise<unknown> {
  const font = `${format.size}px ${fontById(format.font).css}`;
  return Promise.all([font, `italic ${font}`, `bold ${font}`].map((f) => document.fonts?.load(f))).catch(() => undefined);
}

/**
 * Each chapter in pages (missing until it's ready): the book's, unless told otherwise.
 * One chapter at a time, without freezing the interface.
 */
export function useChapterLayouts(chapters: ChapterText[], format: BookFormat, geometry?: PageGeometry): Record<string, ChapterLayout | undefined> {
  const [, setDone] = useState(0);
  const g = geometry ?? pageGeometry(format.page);
  const out: Record<string, ChapterLayout | undefined> = {};
  let next: ChapterText | null = null;
  for (const c of chapters) {
    out[c.id] = cached(c, format, g);
    if (!out[c.id]) next ??= c;
  }
  const key = next && layoutKey(next, format, g);
  const content = next?.content;

  useEffect(() => {
    if (!next) return;
    const chapter = next;
    let cancelled = false;
    void fontReady(format)
      .then(() => new Promise((r) => setTimeout(r, 0))) // let the interface breathe between chapters
      .then(() => {
        if (cancelled) return;
        layOut(chapter, format, g);
        setDone((n) => n + 1);
      });
    return () => { cancelled = true; };
    // `key` and `content` identify the next chapter to lay out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, content]);

  return out;
}

/** How many pages each chapter takes (missing until it's counted). */
export function useChapterPages(chapters: ChapterText[], format: BookFormat): Record<string, number | undefined> {
  const layouts = useChapterLayouts(chapters, format);
  return Object.fromEntries(Object.entries(layouts).map(([id, l]) => [id, l?.pages]));
}
