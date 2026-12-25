import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { File, Plus } from "lucide-react";
import type { Editor } from "@tiptap/core";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { RichText } from "../../editor/RichText";
import { FindBar } from "../../editor/FindBar";
import { FindProvider } from "../../editor/FindContext";
import type { PageGeometry } from "../../editor/bookFormat";
import { ChapterType, chapterNumbers, showsPageNumbers } from "../../model/documents";
import type { DocMeta } from "../../model/types";
import { Button } from "../../ui";
import { ChapterStrip } from "./ChapterStrip";
import type { Place, Visible } from "./ManuscriptView";

/** Chapters closer than this to the screen (px) have their editor ready; the rest are blank pages */
const NEAR = 1400;
/** Delay between one chapter and the next when bringing in all of them (to search) */
const BRING_IN_MS = 30;
/** Bringing in a chapter is felt while typing: it waits for a pause this long */
const TYPING_PAUSE_MS = 500;
/** Typical stored length of a page of text, for the chapters not counted yet */
const CHARS_PER_PAGE = 2200;
/** Space left above a chapter when jumping to it */
const JUMP_MARGIN = 20;

/**
 * Writing the whole book: the chapters one after the other, as pages of a single document. Each chapter is still
 * its own text with its own editor, created only near the screen: a long book would be slow with all of them open.
 */
export function ManuscriptFlow({ chapters, contents, pages, first, geometry, jump, fresh, toolbarSlot, onAdd, onPages, onVisible }: {
  chapters: DocMeta[];
  /** Texts as they were on opening the view (to estimate the length of what isn't counted) */
  contents: Record<string, string>;
  pages: Record<string, number | undefined>;
  first: Record<string, number | null>;
  geometry: PageGeometry;
  jump: Place;
  /** Chapter just created: the cursor goes to its title */
  fresh?: string;
  toolbarSlot: HTMLElement | null;
  onAdd: (type: ChapterType) => void;
  onPages: (id: string, pages: number) => void;
  onVisible: (visible: Visible) => void;
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const editors = useRef(new Map<string, Editor>());
  const ids = chapters.map((c) => c.id);
  const numbers = chapterNumbers(chapters);
  const order = ids.join(",");
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const step = geometry.height + geometry.gap;
  const pagesOf = (id: string) => Math.max(1, pages[id] ?? Math.ceil((contents[id]?.length ?? 0) / CHARS_PER_PAGE));
  const now = useRef({ pagesOf, first, step, onVisible });
  now.current = { pagesOf, first, step, onVisible };

  const sectionOf = (id: string) => scroller.current?.querySelector<HTMLElement>(`[data-chapter="${id}"]`) ?? null;

  /* ---------- Which chapters have their editor ---------- */

  const [near, setNear] = useState<ReadonlySet<string>>(() => new Set([jump.chapter]));
  useEffect(() => {
    const root = scroller.current!;
    const observer = new IntersectionObserver((entries) => {
      setNear((prev) => {
        const next = new Set(prev);
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.chapter!;
          if (e.isIntersecting) next.add(id);
          // The chapter being written keeps its editor, wherever the screen is
          else if (!e.target.contains(document.activeElement)) next.delete(id);
        }
        return next;
      });
    }, { root, rootMargin: `${NEAR}px 0px` });
    for (const el of Array.from(root.querySelectorAll("[data-chapter]"))) observer.observe(el);
    return () => observer.disconnect();
  }, [order]);

  // Ctrl+F searches the whole book: bring in every chapter, little by little, starting with what's on screen
  const [searching, setSearching] = useState(false);
  const [brought, setBrought] = useState(0);
  const lastKey = useRef(0);
  useEffect(() => { if (searching) lastKey.current = performance.now(); }, [searching]);
  useEffect(() => {
    if (!searching) { setBrought(0); return; }
    if (brought >= idsRef.current.length) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const pause = lastKey.current + TYPING_PAUSE_MS - performance.now();
      if (pause > 0) timer = setTimeout(next, pause); else setBrought((n) => n + 1);
    };
    timer = setTimeout(next, BRING_IN_MS);
    return () => clearTimeout(timer);
  }, [searching, brought]);

  /* ---------- Scrolling ---------- */

  const [toolbarFor, setToolbarFor] = useState(jump.chapter);
  const focused = useRef<string | null>(null);
  const frame = useRef(0);
  const track = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const root = scroller.current;
      if (!root) return;
      const { pagesOf, first, step, onVisible } = now.current;
      const sections = Array.from(root.querySelectorAll<HTMLElement>("[data-chapter]"));
      const line = root.scrollTop + root.clientHeight * 0.35;
      const current = sections.filter((s) => s.offsetTop <= line).pop() ?? sections[0];
      if (!current) return;
      const id = current.dataset.chapter!;
      const page = Math.max(0, Math.min(pagesOf(id) - 1, Math.floor((line - current.offsetTop) / step)));
      const start = first[id] ?? null;
      const number = start === null ? null : start + page;
      onVisible({ place: { chapter: id, page }, from: number, to: number });
      // The formatting bar works on the chapter with the cursor, or the one on screen if the cursor was left behind
      const own = focused.current ? sections.find((s) => s.dataset.chapter === focused.current) : undefined;
      const ownVisible = own && own.offsetTop < root.scrollTop + root.clientHeight && own.offsetTop + own.offsetHeight > root.scrollTop;
      setToolbarFor(ownVisible ? own.dataset.chapter! : id);
    });
  }, []);
  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []);
  useEffect(track, [track, pages, first, order]);

  // Go to a chapter (or page)
  useLayoutEffect(() => {
    const root = scroller.current;
    const section = sectionOf(jump.chapter);
    if (!root || !section) return;
    root.scrollTop = section.offsetTop + jump.page * now.current.step - JUMP_MARGIN;
    setNear((prev) => (prev.has(jump.chapter) ? prev : new Set(prev).add(jump.chapter)));
    track();
  }, [jump, track]);

  // A chapter above the screen changed height (it was just counted): keep what's on screen in its place
  useEffect(() => {
    const root = scroller.current!;
    const heights = new Map<Element, number>();
    const observer = new ResizeObserver((entries) => {
      const byPosition = entries.map((e) => e.target as HTMLElement).sort((a, b) => a.offsetTop - b.offsetTop);
      for (const el of byPosition) {
        const before = heights.get(el);
        const height = el.offsetHeight;
        heights.set(el, height);
        // (the chapter being written grows where the cursor is: the editor already keeps that in view)
        if (before === undefined || before === height || el.contains(document.activeElement)) continue;
        if (el.offsetTop + before <= root.scrollTop + 1) root.scrollTop += height - before;
      }
      track();
    });
    for (const el of Array.from(root.querySelectorAll("[data-chapter]"))) observer.observe(el);
    return () => observer.disconnect();
  }, [order, track]);

  /* ---------- From one chapter to the next with the arrow keys ---------- */

  const onEditor = useCallback((id: string, editor: Editor | null) => {
    if (editor) editors.current.set(id, editor); else editors.current.delete(id);
  }, []);
  const onEdge = useCallback((id: string, direction: 1 | -1) => {
    const list = idsRef.current;
    const other = editors.current.get(list[list.indexOf(id) + direction]);
    if (!other || other.isDestroyed) return false;
    other.commands.focus(direction === 1 ? "start" : "end");
    return true;
  }, []);

  return (
    <FindProvider>
      <div className="flow-area" onKeyDownCapture={() => { lastKey.current = performance.now(); }}>
        <FindBar onOpenChange={setSearching} loading={brought < ids.length} />
        <div ref={scroller} className="flow" data-scroller onScroll={track}
          onFocus={(e) => {
            focused.current = (e.target as HTMLElement).closest<HTMLElement>("[data-chapter]")?.dataset.chapter ?? null;
            track();
          }}>
          {ids.map((id, i) => (
            <FlowChapter key={id} id={id} number={numbers[id]} ready={near.has(id) || i < brought} pages={pagesOf(id)} firstPage={first[id] ?? null}
              geometry={geometry} fresh={fresh === id} toolbarSlot={toolbarFor === id ? toolbarSlot : null}
              onPages={onPages} onEditor={onEditor} onEdge={onEdge} />
          ))}
          {ids.length === 0 && <p className="whole-book__empty">{t.manuscript.noChapters}</p>}
          <div className="flow__end">
            <Button icon={<Plus size={14} />} onClick={() => onAdd(ChapterType.Chapter)}>{t.manuscript.addChapter}</Button>
            <Button variant="ghost" icon={<File size={14} />} onClick={() => onAdd(ChapterType.FreePage)}>{t.manuscript.addFreePage}</Button>
          </div>
        </div>
      </div>
    </FindProvider>
  );
}

/**
 * One chapter of the book: its editor, or blank pages of the same height while it's far from the screen.
 * A free page is the same without the title on top.
 */
const FlowChapter = memo(function FlowChapter({ id, number, ready, pages, firstPage, geometry, fresh, toolbarSlot, onPages, onEditor, onEdge }: {
  id: string;
  /** null = a free page */
  number: number | null;
  ready: boolean;
  pages: number;
  firstPage: number | null;
  geometry: PageGeometry;
  fresh: boolean;
  toolbarSlot: HTMLElement | null;
  onPages: (id: string, pages: number) => void;
  onEditor: (id: string, editor: Editor | null) => void;
  onEdge: (id: string, direction: 1 | -1) => boolean;
}) {
  const t = useT();
  const title = useApp((s) => s.docs.find((d) => d.id === id)?.title ?? "");
  const pageNumbers = useApp((s) => {
    const d = s.docs.find((x) => x.id === id);
    return !d || showsPageNumbers(d);
  });
  const free = number === null;
  const content = useApp((s) => s.contents[id] ?? "");
  const writeChapter = useApp((s) => s.writeChapter);
  const updateDocMeta = useApp((s) => s.updateDocMeta);
  const height = useMemo(() => pages * (geometry.height + geometry.gap) - geometry.gap, [pages, geometry]);
  const placeholder = `${t.manuscript.chapter} ${number}`;
  const onTitle = (v: string) => updateDocMeta(id, { title: v });

  return (
    <section data-chapter={id} className="flow__chapter" style={{ minHeight: height }}>
      {ready && <ChapterStrip id={id} />}
      {!ready ? (
        <div className="paged__sheets" aria-hidden="true">
          {Array.from({ length: pages }, (_, i) => (
            <div key={i} className="paged__sheet" style={{ top: i * (geometry.height + geometry.gap) }} />
          ))}
        </div>
      ) : (
        // Remounted when it changes type: the placeholder is set when the editor is created
        <RichText key={free ? "free" : "chapter"} appearance="manuscript" ownerId={id} field="content" value={content}
          placeholder={free ? t.manuscript.freePageHere : t.manuscript.writeHere}
          onChange={(v) => writeChapter(id, v)} pages={geometry} onPages={(n) => onPages(id, n)} firstPage={firstPage} pageNumbers={pageNumbers}
          title={free ? undefined : title} titlePlaceholder={placeholder} autoFocusTitle={fresh && title === ""} onTitle={onTitle} toolbarSlot={toolbarSlot}
          onEditor={(e) => {
            onEditor(id, e);
            // A new free page has no title to type first: the cursor goes to its text
            if (e && fresh && free) e.commands.focus("start");
          }}
          onEdge={(d) => onEdge(id, d)} />
      )}
    </section>
  );
});
