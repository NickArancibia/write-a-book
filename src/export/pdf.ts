import { PDFDocument, popGraphicsState, pushGraphicsState, rgb, setCharacterSpacing, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { PAGE_SIZES, pageGeometry, type PageGeometry } from "../editor/bookFormat";
import { WRITING_FONTS, fontById, type WritingFont } from "../editor/fonts";
import { fontFileBytes, fontFileUrl, fontsUsed } from "./fontFiles";
import { chapterHtml, mountChapter, type MountedChapter } from "../editor/chapterLayout";
import { onWhite, parseColor, type Rgba } from "../lib/color";
import { chapterHeading, type ExportBook } from "./book";

/**
 * The book as a PDF that looks like the page view: each chapter is laid out off-screen with the same
 * format, page size and page breaks as the editor (`mountChapter`), then every word is drawn at the position
 * the browser gave it, with the book's fonts embedded.
 *
 * The off-screen layout uses the very font files that go into the PDF (static instances, loaded as
 * "WAB Export <id>" faces): the app's variable fonts adjust their letters to the size (optical sizing),
 * so measuring with them and drawing with the static files made words overlap.
 */


const PT_PER_CM = 72 / 2.54;
const INK = rgb(0, 0, 0);
const MUTED = rgb(0.27, 0.27, 0.27);

interface Fonts { get(font: WritingFont, bold: boolean, italic: boolean): Promise<PDFFont> }

function fontLoader(pdf: PDFDocument): Fonts {
  const cache = new Map<string, Promise<PDFFont>>();
  return {
    get(font, bold, italic) {
      const key = `${font.files}-${bold}-${italic}`;
      let hit = cache.get(key);
      if (!hit) {
        hit = fontFileBytes(font, { bold, italic }).then((bytes) => pdf.embedFont(bytes, { subset: true }));
        cache.set(key, hit);
      }
      return hit;
    },
  };
}

const EXPORT_FAMILY = "WAB Export ";
const exportFamily = (f: WritingFont) => `"${EXPORT_FAMILY}${f.id}", serif`;

/** The writing font a computed font-family refers to ("WAB Export newsreader", serif → Newsreader). */
function fontOfFamily(family: string, fallback: WritingFont): WritingFont {
  const first = family.split(",")[0].replace(/["']/g, "").trim();
  return first.startsWith(EXPORT_FAMILY) ? fontById(first.slice(EXPORT_FAMILY.length)) : fallback;
}

/** Registers the static files of these fonts as "WAB Export <id>" faces and waits until they're ready. */
async function loadLayoutFonts(fonts: WritingFont[]) {
  const faces: FontFace[] = [];
  for (const font of fonts) {
    for (const [bold, italic] of [[false, false], [false, true], [true, false], [true, true]]) {
      const url = await fontFileUrl(font, { bold, italic });
      if (url) faces.push(new FontFace(`${EXPORT_FAMILY}${font.id}`, `url(${url})`, { weight: bold ? "700" : "400", style: italic ? "italic" : "normal" }));
    }
  }
  await Promise.all(faces.map(async (face) => { document.fonts.add(await face.load()); }));
}

const toRgb = (c: Rgba) => rgb(c.r / 255, c.g / 255, c.b / 255);

/* ---------- Off-screen layout ---------- */

/** A chapter rendered like the page view, with the fonts that go into the PDF. */
function layoutChapter(html: string, book: ExportBook): MountedChapter {
  return mountChapter(html, book.format, (wrap, body) => {
    // Lay out with the files that go into the PDF, and without the interface's stylistic sets
    wrap.style.setProperty("--book-font", exportFamily(fontById(book.format.font)));
    wrap.style.setProperty("--font-display", exportFamily(fontById("cinzel")));
    wrap.style.fontFeatureSettings = "normal";
    for (const el of Array.from(body.querySelectorAll<HTMLElement>("[style*='font-family']"))) {
      const chosen = WRITING_FONTS.find((f) => f.css.replace(/["'\s]/g, "") === el.style.fontFamily.replace(/["'\s]/g, ""));
      el.style.fontFamily = chosen ? exportFamily(chosen) : exportFamily(fontById(book.format.font));
    }
  });
}

/** A run of text on one line, as the browser placed it (px from the top-left of the chapter's first page). */
interface Fragment {
  text: string;
  x: number; top: number; width: number; height: number;
  el: Element;
  /** Whitespace: only its background/decorations are drawn */
  space: boolean;
}

function fragments(body: HTMLElement): Fragment[] {
  const origin = body.getBoundingClientRect();
  const out: Fragment[] = [];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const el = node.parentElement!;
    if (el.closest(".page-gap") && !el.classList.contains("page-gap__hyphen")) continue;
    const text = node.data;
    for (const m of text.matchAll(/\s+|\S+/g)) {
      const start = m.index!, end = start + m[0].length;
      const space = /^\s/.test(m[0]);
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 || !space);
      if (rects.length === 1 || space) {
        for (const r of rects) out.push({ text: m[0], x: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height, el, space });
        continue;
      }
      // A word split across lines (very long word): one fragment per line, character by character
      let cur: Fragment | null = null;
      for (let i = start; i < end; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getClientRects()[0];
        if (!r) continue;
        const top = r.top - origin.top;
        if (cur && Math.abs(cur.top - top) < 1) { cur.text += text[i]; cur.width = r.right - origin.left - cur.x; continue; }
        cur = { text: text[i], x: r.left - origin.left, top, width: r.width, height: r.height, el, space: false };
        out.push(cur);
      }
    }
  }
  return out;
}

/** Distance from the top of a text box to its baseline, measured once per font and size. */
function baselineProbe() {
  const cache = new Map<string, number>();
  return (el: Element): number => {
    const cs = getComputedStyle(el);
    const key = `${cs.fontFamily}|${cs.fontWeight}|${cs.fontStyle}|${cs.fontSize}`;
    let v = cache.get(key);
    if (v === undefined) {
      const probe = document.createElement("span");
      Object.assign(probe.style, { position: "absolute", left: "-100000px", top: "0", font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} / normal ${cs.fontFamily}`, whiteSpace: "nowrap" });
      probe.textContent = "Hxg";
      const mark = document.createElement("span");
      Object.assign(mark.style, { display: "inline-block", width: "0", height: "0", verticalAlign: "baseline" });
      probe.append(mark);
      document.body.append(probe);
      v = mark.getBoundingClientRect().top - probe.getBoundingClientRect().top;
      probe.remove();
      cache.set(key, v);
    }
    return v;
  };
}

/* ---------- Drawing ---------- */

export async function bookToPdf(book: ExportBook, onProgress?: (done: number, total: number) => void): Promise<Uint8Array> {
  const g = pageGeometry(book.format.page);
  const size = PAGE_SIZES[book.format.page];
  const pageW = size.width * PT_PER_CM;
  const pageH = size.height * PT_PER_CM;
  const k = pageW / g.width; // pt per px
  const bookFont = fontById(book.format.font);
  const display = WRITING_FONTS.find((f) => f.id === "cinzel")!;

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(book.title || "—");
  pdf.setLanguage(book.lang);
  pdf.setCreator("Write A Book");
  const fonts = fontLoader(pdf);

  // The browser must lay out with these fonts loaded (otherwise word positions come from a fallback font)
  await loadLayoutFonts(fontsUsed(book, true));

  if (book.options.titlePage) {
    const page = pdf.addPage([pageW, pageH]);
    const font = await fonts.get(display, false, false);
    const fontSize = book.format.size * 2.4 * k;
    const lines = wrapText(book.title || "—", font, fontSize, (g.width - g.left - g.right) * k);
    lines.forEach((line, i) => {
      const w = font.widthOfTextAtSize(line, fontSize);
      page.drawText(line, { x: (pageW - w) / 2, y: pageH * 0.62 - i * fontSize * 1.3, size: fontSize, font, color: INK });
    });
  }

  const numberFont = await fonts.get(bookFont, false, false);
  const baseline = baselineProbe();
  let pageNumber = 0;

  for (const [ci, ch] of book.chapters.entries()) {
    onProgress?.(ci, book.chapters.length);
    await new Promise((r) => setTimeout(r, 0)); // keep the interface responsive between chapters
    const head = chapterHeading(book, ch);
    const { wrap, body, pages } = layoutChapter(chapterHtml(ch.doc, head?.title ?? "", head?.label, !!head), book);
    try {
      const sheets: PDFPage[] = [];
      for (let p = 0; p < Math.max(1, pages); p++) {
        const sheet = pdf.addPage([pageW, pageH]);
        sheets.push(sheet);
        pageNumber++;
        if (!ch.pageNumbers) continue;
        const label = String(pageNumber);
        const numSize = book.format.size * 0.78 * k;
        const w = numberFont.widthOfTextAtSize(label, numSize);
        sheet.drawText(label, { x: (pageW - w) / 2, y: (g.bottom / 2) * k - numSize * 0.35, size: numSize, font: numberFont, color: MUTED });
      }
      const stride = g.height + g.gap;
      const at = (topPx: number) => {
        const p = Math.min(sheets.length - 1, Math.max(0, Math.floor(topPx / stride)));
        return { sheet: sheets[p], y: (px: number) => pageH - (px - p * stride) * k };
      };
      await drawFragments(fragments(body), at, baseline, fonts, bookFont, k, body);
      await drawExtras(body, at, fonts, bookFont, k, g);
    } finally {
      wrap.remove();
    }
  }
  onProgress?.(book.chapters.length, book.chapters.length);
  return pdf.save();
}

type At = (topPx: number) => { sheet: PDFPage; y: (px: number) => number };

/** Rounded to 1/100 pt: invisible, and keeps the page contents small (they compress much better). */
const r2 = (n: number) => Math.round(n * 100) / 100;

interface RunStyle {
  fontSize: number; bold: boolean; italic: boolean; upper: boolean; letterSpacing: number; family: string;
  color: ReturnType<typeof rgb>; background: ReturnType<typeof rgb> | null; decorations: string[];
}

async function drawFragments(frags: Fragment[], at: At, baseline: (el: Element) => number, fonts: Fonts, bookFont: WritingFont, k: number, body: HTMLElement) {
  // Computed styles are slow: one lookup per element, not per word
  const styles = new Map<Element, RunStyle>();
  const styleOf = (el: Element): RunStyle => {
    let st = styles.get(el);
    if (!st) {
      const cs = getComputedStyle(el);
      const mark = el.closest("mark");
      const bg = mark && body.contains(mark) ? parseColor(getComputedStyle(mark).backgroundColor) : null;
      const explicit = el.closest<HTMLElement>("[style*='color']");
      const own = explicit && body.contains(explicit) ? parseColor(explicit.style.color) : null;
      const spacing = parseFloat(cs.letterSpacing);
      st = {
        fontSize: parseFloat(cs.fontSize) * k,
        bold: parseInt(cs.fontWeight, 10) >= 550,
        italic: cs.fontStyle !== "normal",
        upper: cs.textTransform === "uppercase",
        letterSpacing: Number.isFinite(spacing) ? spacing * k : 0,
        family: cs.fontFamily,
        color: own ? toRgb(onWhite(own)) : el.closest("blockquote") ? MUTED : INK,
        background: bg && bg.a > 0 ? toRgb(onWhite(bg)) : null,
        decorations: ["u", "s", "del", "strike"].filter((t) => el.closest(t)),
      };
      styles.set(el, st);
    }
    return st;
  };

  for (let i = 0; i < frags.length; i++) {
    const f = frags[i];
    const st = styleOf(f.el);
    const { sheet, y } = at(f.top + f.height / 2);
    const base = r2(y(f.top + baseline(f.el)));
    const x = r2(f.x * k);
    const size = r2(st.fontSize);

    if (st.background) sheet.drawRectangle({ x, y: r2(y(f.top + f.height)), width: r2(f.width * k), height: r2(f.height * k), color: st.background });
    for (const d of st.decorations) {
      const lineY = r2(d === "u" ? base - size * 0.12 : base + size * 0.28);
      sheet.drawLine({ start: { x, y: lineY }, end: { x: r2((f.x + f.width) * k), y: lineY }, thickness: r2(Math.max(0.4, size * 0.05)), color: st.color });
    }
    if (f.space) continue;

    const font = await fonts.get(fontOfFamily(st.family, bookFont), st.bold, st.italic);
    const word = st.upper ? f.text.toLocaleUpperCase() : f.text;
    if (st.letterSpacing) {
      // Letter-spaced text (titles): one character at a time, the browser's spacing between them
      let cx = f.x * k;
      for (const c of word) {
        sheet.drawText(c, { x: r2(cx), y: base, size, font, color: st.color });
        cx += font.widthOfTextAtSize(c, size) + st.letterSpacing;
      }
      continue;
    }
    // The space after the word goes in the same run (copying text from the PDF keeps words apart)
    const next = frags[i + 1];
    const text = next?.space && Math.abs(next.top - f.top) < 1 && !next.el.closest(".page-gap") ? `${word} ` : word;
    // Same font files as the layout, so widths match; a visible residual (kerning) is absorbed by the spacing
    const chars = [...word].length;
    const residual = f.width * k - font.widthOfTextAtSize(word, size);
    const extra = chars > 1 && Math.abs(residual) > 0.3 ? Math.round((residual / (chars - 1)) * 1000) / 1000 : 0;
    if (extra) sheet.pushOperators(pushGraphicsState(), setCharacterSpacing(extra));
    sheet.drawText(text, { x, y: base, size, font, color: st.color });
    if (extra) sheet.pushOperators(popGraphicsState());
  }
}

/** What isn't text in the DOM: scene breaks (drawn by CSS), list markers and quote bars. */
async function drawExtras(body: HTMLElement, at: At, fonts: Fonts, bookFont: WritingFont, k: number, g: PageGeometry) {
  const origin = body.getBoundingClientRect();
  const font = await fonts.get(bookFont, false, false);
  const rel = (r: DOMRect) => ({ x: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height });

  for (const hr of Array.from(body.querySelectorAll("hr"))) {
    const r = rel(hr.getBoundingClientRect());
    const fontSize = parseFloat(getComputedStyle(hr).fontSize) * 1.15 * k;
    const { sheet, y } = at(r.top + r.height / 2);
    const gapW = fontSize; // em spaces between the asterisks
    const star = font.widthOfTextAtSize("*", fontSize);
    const total = star * 3 + gapW * 2;
    const x0 = (r.x + r.width / 2) * k - total / 2;
    for (let i = 0; i < 3; i++) sheet.drawText("*", { x: x0 + i * (star + gapW), y: y(r.top + r.height / 2) - fontSize * 0.45, size: fontSize, font, color: MUTED });
  }

  for (const li of Array.from(body.querySelectorAll("li"))) {
    const list = li.parentElement!;
    const first = li.querySelector("p") ?? li;
    const r = rel(first.getBoundingClientRect());
    const cs = getComputedStyle(first);
    const fontSize = parseFloat(cs.fontSize) * k;
    const lineH = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5;
    const marker = list.tagName === "OL" ? `${Array.from(list.children).indexOf(li) + 1}.` : "•";
    const { sheet, y } = at(r.top + 1);
    const w = font.widthOfTextAtSize(marker, fontSize);
    sheet.drawText(marker, { x: r.x * k - w - fontSize * 0.4, y: y(r.top + lineH / 2) - fontSize * 0.32, size: fontSize, font, color: INK });
  }

  const stride = g.height + g.gap;
  for (const q of Array.from(body.querySelectorAll("blockquote"))) {
    const r = rel(q.getBoundingClientRect());
    // One bar per page the quote spans
    for (let top = r.top; top < r.top + r.height;) {
      const p = Math.floor(top / stride);
      const bottom = Math.min(r.top + r.height, p * stride + g.height - g.bottom);
      const { sheet, y } = at(top);
      if (bottom > top) sheet.drawLine({ start: { x: r.x * k, y: y(top) }, end: { x: r.x * k, y: y(bottom) }, thickness: 1.2, color: rgb(0.7, 0.7, 0.7) });
      top = (p + 1) * stride + g.top;
    }
  }
}

/** Splits a title into lines that fit `maxWidth`. */
function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
