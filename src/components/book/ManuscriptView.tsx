import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AArrowDown, AArrowUp, ChevronLeft, ChevronRight, List } from "lucide-react";
import { useApp } from "../../store";
import type { ManuscriptMode, Selection } from "../../store/types";
import { dictFor, useLocale, useT } from "../../i18n";
import { bookChapters } from "../../hooks/useBookChapters";
import { useBookIndex } from "../../hooks/useBookIndex";
import { bookFormatStyle, pageGeometry, pageStyle } from "../../editor/bookFormat";
import { useChapterLayouts, type ChapterText } from "../../editor/chapterLayout";
import { ChapterType, DocKind, chapterNumbers } from "../../model/documents";
import { baseLanguage, htmlLang } from "../../model/language";
import { numberPages } from "../../model/pageNumbers";
import { IconButton, Segmented } from "../../ui";
import { BookPanel, type BookPanelTab } from "./BookPanel";
import { ChapterIndex } from "./ChapterIndex";
import { ManuscriptFlow } from "./ManuscriptFlow";
import { ReadingView } from "./ReadingView";
import { useReadingSize } from "./useReadingSize";
import { loadExportChoices } from "./exportChoices";

/** A spot in the book: a chapter and a page within it (from 0). */
export interface Place { chapter: string; page: number }

/** Where the reader is, for the top bar: the pages on screen, by their number in the book. */
export interface Visible { place: Place; from: number | null; to: number | null }

/** px: the index panel (see whole-book.css), and what the page needs around it */
const INDEX_WIDTH = 232;
const PAGE_MARGINS = 44;

/**
 * The whole book on one screen, with an index to jump to any chapter: to write (all the chapters in a row,
 * editable) or to read (two pages side by side). Switching between the two keeps the place.
 */
export function ManuscriptView({ selection }: { selection: Extract<Selection, { kind: "manuscript" }> }) {
  const { book: bookId, mode, chapter } = selection;
  const t = useT();
  const locale = useLocale();
  const book = useApp((s) => s.docs.find((d) => d.id === bookId));
  const docs = useApp((s) => s.docs);
  const bookFormat = useApp((s) => s.bookFormat);
  const select = useApp((s) => s.select);
  const setOpenChapter = useApp((s) => s.setOpenChapter);
  const indexOpen = useBookIndex((s) => s.on);
  const toggleIndex = useBookIndex((s) => s.toggle);
  const createDoc = useApp((s) => s.createDoc);
  const size = useReadingSize();
  const chapters = useMemo(() => bookChapters(docs, bookId), [docs, bookId]);
  const geometry = useMemo(() => pageGeometry(bookFormat.page), [bookFormat.page]);

  // While writing, the pages of the open chapters come from their editors: laying out the text again off-screen
  // on every pause would be felt. The text is only read again when switching to reading.
  const liveContents = useApp((s) => (mode === "read" ? s.contents : null));
  const [frozen, setFrozen] = useState(() => useApp.getState().contents);
  if (liveContents && liveContents !== frozen) setFrozen(liveContents);
  const contents = liveContents ?? frozen;
  const [counted, setCounted] = useState<Record<string, number>>({});
  const onPages = useCallback((id: string, n: number) => {
    if (n > 0) setCounted((c) => (c[id] === n ? c : { ...c, [id]: n }));
  }, []);

  const chapterNumber = chapterNumbers(chapters);
  const numbered = useMemo(() => mode === "read" && loadExportChoices().options.numberChapters, [mode]);
  const texts = chapters.map((c): ChapterText => ({
    id: c.id, title: c.title, content: contents[c.id] ?? "", free: c.chapterType === ChapterType.FreePage,
  }));
  const layouts = useChapterLayouts(texts, bookFormat);
  const pages: Record<string, number | undefined> = {};
  for (const c of chapters) pages[c.id] = (mode === "write" ? counted[c.id] : undefined) ?? layouts[c.id]?.pages;
  const numbers = numberPages(chapters.map((c) => c.id), pages);

  const firstPlace: Place = { chapter: chapter ?? chapters[0]?.id ?? "", page: 0 };
  /** Where to go: a new object is a new request */
  const [jump, setJump] = useState<Place>(firstPlace);
  const [visible, setVisible] = useState<Visible>({ place: firstPlace, from: null, to: null });
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const onVisible = useCallback((next: Visible) => {
    const v = visibleRef.current;
    if (v.place.chapter === next.place.chapter && v.place.page === next.place.page && v.from === next.from && v.to === next.to) return;
    setVisible(next);
    setOpenChapter(next.place.chapter);
  }, [setOpenChapter]);

  // Choosing a chapter (in the sidebar, the book page…) goes to it
  const keepPlace = useRef(true); // the first one is where the view opened
  useEffect(() => {
    if (keepPlace.current) { keepPlace.current = false; return; }
    if (selection.chapter) setJump({ chapter: selection.chapter, page: 0 });
  }, [selection]);
  /** Turns the page in the reading view */
  const turn = useRef<((direction: 1 | -1) => void) | null>(null);

  // The index goes next to the page if both fit; if not, it only opens on request, over the page
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [roomy, setRoomy] = useState(true);
  const [peeking, setPeeking] = useState(false);
  const [tab, setTab] = useState<BookPanelTab>("index");
  useEffect(() => {
    if (!root) return;
    const measure = () => setRoomy(mode === "read" || root.clientWidth >= INDEX_WIDTH + geometry.width + PAGE_MARGINS);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    return () => resize.disconnect();
  }, [root, mode, geometry.width]);
  const indexShown = roomy ? indexOpen : peeking;

  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);

  if (!book) return null;

  const changeMode = (next: ManuscriptMode) => {
    if (next === mode) return;
    setJump({ ...visible.place });
    keepPlace.current = true;
    setCounted({});
    if (next === "write") setFrozen(useApp.getState().contents);
    select({ kind: "manuscript", book: bookId, mode: next, chapter: visible.place.chapter });
  };

  return (
    <div ref={setRoot} className="whole-book" style={{ ...bookFormatStyle(bookFormat), ...pageStyle(geometry) }}>
      <header className="whole-book__bar">
        <div className="whole-book__side">
          <IconButton label={indexShown ? t.wholeBook.hideIndex : t.wholeBook.showIndex} tooltipSide="bottom"
            icon={<List size={16} />} onClick={() => (roomy ? toggleIndex() : setPeeking(!peeking))} />
          <button type="button" className="whole-book__title" onClick={() => select({ kind: "doc", id: bookId })}>
            {book.title || t.common.untitled}
          </button>
        </div>
        <Segmented<ManuscriptMode> size="md" ariaLabel={t.wholeBook.mode} value={mode} onChange={changeMode}
          options={[{ value: "write", label: t.wholeBook.write }, { value: "read", label: t.wholeBook.read }]} />
        <div className="whole-book__side whole-book__side--end">
          <span className="whole-book__place">
            {visible.from !== null && visible.to !== null ? t.wholeBook.place(visible.from, visible.to, numbers.total, locale) : ""}
          </span>
          {mode === "read" && (
            <>
              <IconButton label={t.wholeBook.smaller} tooltipSide="bottom" icon={<AArrowDown size={17} />} disabled={!size.canShrink} onClick={size.shrink} />
              <IconButton label={t.wholeBook.bigger} tooltipSide="bottom" icon={<AArrowUp size={17} />} disabled={!size.canGrow} onClick={size.grow} />
              <IconButton label={t.wholeBook.prev} tooltipSide="bottom" icon={<ChevronLeft size={16} />} onClick={() => turn.current?.(-1)} />
              <IconButton label={t.wholeBook.next} tooltipSide="bottom" icon={<ChevronRight size={16} />} onClick={() => turn.current?.(1)} />
            </>
          )}
        </div>
      </header>
      <div className="whole-book__body">
        {indexShown && (
          <BookPanel tab={tab} onTab={setTab} chapters={chapters} floating={!roomy} onPick={() => setPeeking(false)}>
            <ChapterIndex chapters={chapters} first={numbers.first} current={visible.place.chapter}
              onPick={(id) => { setJump({ chapter: id, page: 0 }); setPeeking(false); }} />
          </BookPanel>
        )}
        <div className="whole-book__main" lang={htmlLang(bookFormat.language)} onMouseDown={() => setPeeking(false)}>
          {mode === "write" ? (
            <>
              <div ref={setToolbarSlot} className="whole-book__toolbar" />
              <ManuscriptFlow chapters={chapters} contents={contents} pages={pages} first={numbers.first} geometry={geometry}
                jump={jump} fresh={selection.fresh ? chapter : undefined} toolbarSlot={toolbarSlot}
                onAdd={(type) => void createDoc(DocKind.Chapter, "", bookId, type)} onPages={onPages} onVisible={onVisible} />
            </>
          ) : chapters.length === 0 ? <p className="whole-book__empty">{t.manuscript.noChapters}</p> : (
            <ReadingView title={book.title || t.common.untitled} bookLayouts={layouts} first={numbers.first} format={bookFormat}
              texts={numbered ? texts.map((c) => (c.free ? c : { ...c, label: `${dictFor(baseLanguage(bookFormat.language)).export.chapterWord} ${chapterNumber[c.id]}` })) : texts}
              textSize={size.value} jump={jump} turn={turn} onVisible={onVisible} />
          )}
        </div>
      </div>
    </div>
  );
}
