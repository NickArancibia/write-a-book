import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useT } from "../../i18n";
import { pageAt, useChapterLayouts, type ChapterLayout, type ChapterText } from "../../editor/chapterLayout";
import { pageStyle, type BookFormat, type PageGeometry } from "../../editor/bookFormat";
import type { Place, Visible } from "./ManuscriptView";

/** Space around the open book */
const MARGIN = 14;
/** Open pages drawn above and below the ones on screen */
const EXTRA = 1;
/** Widest line, in letter sizes (longer ones are tiring to read) */
const MAX_LINE_EM = 36;
const RESIZE_DELAY_MS = 150;

type Sheet = { kind: "title" } | { kind: "page"; chapter: string; page: number };

/** Pages made to measure for the screen. The text is laid out at the book's letter size and then scaled to the chosen one. */
interface Fit { geometry: PageGeometry; scale: number }

function fitToScreen(width: number, height: number, textSize: number, bookSize: number): Fit {
  const scale = textSize / bookSize;
  const room = (width - 2 * MARGIN) / 2;
  const side = Math.max(28, Math.min(72, room * 0.085));
  const pageW = Math.min(room, MAX_LINE_EM * textSize + 2 * side);
  const pageH = height - 2 * MARGIN;
  const px = (screen: number) => Math.round(screen / scale);
  return { scale, geometry: { width: px(pageW), height: px(pageH), top: px(34), bottom: px(34), left: px(side), right: px(side), gap: 0 } };
}

/**
 * Reading the book, like an e-reader: two pages side by side that fill the screen, with the letter size of your choice.
 * These pages aren't the book's, so the place is told by the book's own page numbers (`bookLayouts`, `first`).
 */
export function ReadingView({ title, texts, bookLayouts, first, format, textSize, jump, turn, onVisible }: {
  title: string;
  texts: ChapterText[];
  /** The chapters in the book's pages */
  bookLayouts: Record<string, ChapterLayout | undefined>;
  first: Record<string, number | null>;
  format: BookFormat;
  /** px on screen */
  textSize: number;
  jump: Place;
  /** Set here: turns to the next or previous pages */
  turn: RefObject<((direction: 1 | -1) => void) | null>;
  onVisible: (visible: Visible) => void;
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [scrollTop, setScrollTop] = useState(0);

  useLayoutEffect(() => {
    const el = scroller.current!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = () => setSize((s) => (s && s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }));
    measure();
    const resize = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(measure, RESIZE_DELAY_MS); });
    resize.observe(el);
    el.focus({ preventScroll: true }); // so the arrow keys scroll it right away
    return () => { clearTimeout(timer); resize.disconnect(); };
  }, []);

  /* ---------- Pages ---------- */

  /** Text to keep on screen when the pages change (bigger letter, resized window): a character of a chapter */
  const anchor = useRef({ chapter: jump.chapter, offset: 0 });

  const fit = useMemo(() => (size && size.width > 0 && size.height > 0 ? fitToScreen(size.width, size.height, textSize, format.size) : null), [size, textSize, format.size]);
  const layouts = useChapterLayouts(fit ? texts : [], format, fit?.geometry);
  // The chapters ready so far, in order (the rest join as they're laid out)
  const missing = texts.findIndex((c) => !layouts[c.id]);
  const readyCount = missing === -1 ? texts.length : missing;
  const signature = texts.slice(0, readyCount).map((c) => `${c.id}:${layouts[c.id]!.pages}`).join(",");
  const sheets = useMemo(() => {
    const out: Sheet[] = [{ kind: "title" }];
    for (const part of signature ? signature.split(",") : []) {
      const [chapter, n] = part.split(":");
      for (let page = 0; page < Number(n); page++) out.push({ kind: "page", chapter, page });
    }
    return out;
  }, [signature]);

  // Until the new pages reach what's being read, the previous ones stay on screen
  const ready = fit && readyCount > texts.findIndex((c) => c.id === anchor.current.chapter);
  const previous = useRef<{ fit: Fit; layouts: typeof layouts; sheets: Sheet[] } | null>(null);
  const shown = ready ? { fit, layouts, sheets } : previous.current;
  useLayoutEffect(() => { previous.current = shown; });

  const pages = shown?.sheets ?? [];
  const spreads = Math.ceil(pages.length / 2);
  const width = shown ? shown.fit.geometry.width * shown.fit.scale : 0;
  const height = shown ? shown.fit.geometry.height * shown.fit.scale : 0;
  const row = height + MARGIN || 1;

  /* ---------- Where we are ---------- */

  const index = Math.max(0, Math.min(spreads - 1, Math.round(scrollTop / row)));
  const now = useRef({ index, row, spreads });
  now.current = { index, row, spreads };

  /** Characters of its chapter that a page goes from and to */
  const rangeOf = (s: Extract<Sheet, { kind: "page" }>) => {
    const starts = shown?.layouts[s.chapter]?.starts ?? [0];
    return { from: starts[s.page] ?? 0, to: s.page + 1 < starts.length ? starts[s.page + 1] - 1 : Infinity };
  };

  useEffect(() => {
    // The screen was just moved and this render doesn't know yet: the next one will
    if (Math.abs((scroller.current?.scrollTop ?? 0) - scrollTop) > 1) return;
    const open = pages.slice(index * 2, index * 2 + 2).filter((s) => s.kind === "page");
    if (!open.length) return;
    const last = open[open.length - 1];
    // If a chapter starts on the right-hand page, that's the one being read
    const main = open[0].chapter === last.chapter ? open[0] : last;
    const a = anchor.current;
    if (!open.some((s) => s.chapter === a.chapter && rangeOf(s).from <= a.offset && a.offset <= rangeOf(s).to)) {
      anchor.current = { chapter: main.chapter, offset: rangeOf(main).from };
    }
    const bookPage = (chapter: string, offset: number) => pageAt(bookLayouts[chapter]?.starts ?? [0], offset);
    const number = (chapter: string, offset: number) => {
      const start = bookLayouts[chapter] ? first[chapter] ?? null : null;
      return start === null ? null : start + bookPage(chapter, offset);
    };
    onVisible({
      place: { chapter: main.chapter, page: bookPage(main.chapter, rangeOf(main).from) },
      from: number(open[0].chapter, rangeOf(open[0]).from),
      to: number(last.chapter, rangeOf(last).to),
    });
  });

  /* ---------- Moving ---------- */

  const doneJump = useRef<Place | null>(null);
  const doneFit = useRef<Fit | null>(null);
  useLayoutEffect(() => {
    if (!shown) return;
    let target = anchor.current;
    const jumping = doneJump.current !== jump;
    if (jumping) {
      // Go to a chapter or a page of the book (as soon as it's laid out)
      const starts = jump.page === 0 ? [0] : bookLayouts[jump.chapter]?.starts;
      if (!starts) return;
      target = { chapter: jump.chapter, offset: starts[Math.min(jump.page, starts.length - 1)] };
    } else if (doneFit.current === shown.fit) return;
    const page = pageAt(shown.layouts[target.chapter]?.starts ?? [0], target.offset);
    const at = pages.findIndex((s) => s.kind === "page" && s.chapter === target.chapter && s.page === page);
    if (at === -1) return;
    anchor.current = target;
    doneJump.current = jump;
    doneFit.current = shown.fit;
    const el = scroller.current!;
    el.scrollTop = Math.floor(at / 2) * row;
    setScrollTop(el.scrollTop);
  });

  /** Where a page turn in progress is going (several in a row add up) */
  const target = useRef<{ index: number; until: number } | null>(null);
  const goTo = useCallback((next: number) => {
    target.current = { index: next, until: Date.now() + 500 };
    scroller.current?.scrollTo({ top: next * now.current.row, behavior: "smooth" });
  }, []);
  const turnPage = useCallback((direction: 1 | -1) => {
    const from = target.current && Date.now() < target.current.until ? target.current.index : now.current.index;
    goTo(Math.max(0, Math.min(now.current.spreads - 1, from + direction)));
  }, [goTo]);
  useEffect(() => {
    turn.current = turnPage;
    return () => { turn.current = null; };
  }, [turn, turnPage]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (el.closest("input, textarea, [contenteditable=true], [role=radiogroup], [role=dialog]")) return;
      const space = e.key === " " && !el.closest("button");
      if (e.key === "ArrowRight" || e.key === "PageDown" || (space && !e.shiftKey)) turnPage(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp" || (space && e.shiftKey)) turnPage(-1);
      else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(now.current.spreads - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turnPage, goTo]);

  /* ---------- Drawing ---------- */

  const from = Math.max(0, Math.floor(scrollTop / row) - EXTRA);
  const to = Math.min(spreads - 1, Math.floor((scrollTop + (size?.height ?? 0)) / row) + EXTRA);
  const visible = shown ? Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i) : [];

  return (
    <div ref={scroller} className="reading" data-scroller tabIndex={-1} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
      {shown && (
        <div className="reading__all" style={{ ...pageStyle(shown.fit.geometry), height: spreads * row + MARGIN }}>
          {visible.map((i) => (
            <div key={i} className="reading__spread" style={{ top: MARGIN + i * row, width: 2 * width, height, marginLeft: -width }}>
              {[pages[i * 2], pages[i * 2 + 1]].map((sheet: Sheet | undefined, side) => (
                <div key={side} className={`reading__side ${side === 0 ? "is-left" : "is-right"}`} style={{ width, height }}>
                  <div className="reading__sheet" style={{ width: shown.fit.geometry.width, height: shown.fit.geometry.height, transform: `scale(${shown.fit.scale})` }}>
                    {sheet && (
                      <SheetView html={sheet.kind === "page" ? shown.layouts[sheet.chapter]?.html ?? "" : null} title={title}
                        offset={sheet.kind === "page" ? sheet.page * (shown.fit.geometry.height + shown.fit.geometry.gap) : 0} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {missing !== -1 && <div className="reading__preparing">{t.wholeBook.preparing}</div>}
    </div>
  );
}

/** One page: a window onto its chapter, moved up to where the page starts. */
const SheetView = memo(function SheetView({ html, title, offset }: {
  /** The chapter laid out in pages (see chapterLayout.ts); null = the title page */
  html: string | null;
  title: string;
  offset: number;
}) {
  if (html === null) return <div className="reading__title">{title}</div>;
  return (
    <div className="paged reading__strip" style={{ top: -offset }}>
      <div className="rich rich--manuscript tiptap ProseMirror" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
});
