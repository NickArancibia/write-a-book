import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { PageGeometry } from "./bookFormat";
import { paginate } from "./paginate";
import { createSelectionPainter } from "./selectionLayer";
import { scrollerOf } from "../lib/scroll";

const paginationKey = new PluginKey<DecorationSet>("pagination");

export interface PaginationStorage {
  /** Page to use; null = continuous page (no breaks) */
  geometry: PageGeometry | null;
  /** Reports how many pages the text takes (0 without pages) */
  onPages: ((pages: number) => void) | null;
  /** Recompute the breaks (e.g. when the page size changes) */
  refresh: () => void;
  /** Layer where the selection highlight is drawn (see selectionLayer.ts) */
  selectionLayer: HTMLElement | null;
}

/**
 * Delay before re-laying out the pages: if a new line shifted the text, as soon as there's a minimal
 * pause; if the height didn't change (typing within a line), only after a long pause.
 */
const RELAYOUT_SOON_MS = 160;
const RELAYOUT_LATER_MS = 900;

/**
 * Page view: separators (decorations) where each page ends. The text is still a single flow;
 * the pages are a background drawing that lines up with the separators.
 */
export const Pagination = Extension.create<object, PaginationStorage>({
  name: "pagination",

  addStorage() {
    return { geometry: null, onPages: null, refresh: () => {}, selectionLayer: null };
  },

  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin<DecorationSet>({
        key: paginationKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const next = tr.getMeta(paginationKey) as DecorationSet | undefined;
            if (next) return next;
            return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
          },
        },
        props: {
          decorations: (state) => paginationKey.getState(state),
          // The up/down arrows can't cross the gap between two pages: we do it by hand
          handleKeyDown: (view, event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return false;
            if (event.altKey || event.ctrlKey || event.metaKey || !storage.geometry) return false;
            return crossPageGap(view, storage.geometry, event.key === "ArrowDown", event.shiftKey);
          },
        },
        view(view) {
          let timer: ReturnType<typeof setTimeout> | null = null;
          let disposed = false;
          let width = view.dom.clientWidth;
          let contentEnd = endOfContent(view);
          const selection = createSelectionPainter(view, () => (storage.geometry ? storage.selectionLayer : null));
          const run = () => {
            timer = null;
            // (a closed editor leaves the page before it's destroyed: there's nothing to measure anymore)
            if (disposed || !view.dom.isConnected) return;
            // Don't touch the DOM in the middle of a dead key (accents) or a mouse selection
            if (view.composing) { schedule(300); return; }
            relayout(view, storage);
            contentEnd = endOfContent(view);
            if (storage.geometry) selection.request(); else selection.clear();
          };
          const schedule = (ms: number) => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(run, ms);
          };
          storage.refresh = () => schedule(0);
          const resize = new ResizeObserver(() => {
            if (view.dom.clientWidth !== width) { width = view.dom.clientWidth; schedule(100); }
          });
          resize.observe(view.dom);
          void document.fonts?.ready.then(() => schedule(0));
          schedule(0);
          return {
            update(v, prevState) {
              if (!v.state.selection.eq(prevState.selection) || v.state.doc !== prevState.doc
                || paginationKey.getState(v.state) !== paginationKey.getState(prevState)) selection.request();
              if (v.state.doc === prevState.doc) return;
              const end = endOfContent(v);
              schedule(Math.abs(end - contentEnd) > 1 ? RELAYOUT_SOON_MS : RELAYOUT_LATER_MS);
            },
            destroy() {
              disposed = true;
              if (timer) clearTimeout(timer);
              resize.disconnect();
              selection.destroy();
            },
          };
        },
      }),
    ];
  },
});

/** Where the text ends (if it changes, a line was added or removed and the pages are out of place) */
function endOfContent(view: EditorView): number {
  const last = view.dom.lastElementChild;
  return last ? last.getBoundingClientRect().bottom - view.dom.getBoundingClientRect().top : 0;
}

/** Column the cursor returns to when moving vertically several times in a row */
let goal: { x: number; pos: number } | null = null;

/** Up/down arrow from the last line of a page (or the first): go to the line on the other page. */
function crossPageGap(view: EditorView, g: PageGeometry, down: boolean, extend: boolean): boolean {
  const sel = view.state.selection;
  const head = sel.head;
  let c: { left: number; top: number; bottom: number };
  try { c = view.coordsAtPos(head); } catch { return false; }
  const base = view.dom.getBoundingClientRect().top;
  // Actual line height (the cursor's is only the glyph height)
  let line = c.bottom - c.top;
  try {
    const { node } = view.domAtPos(head);
    const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
    const lh = el ? parseFloat(getComputedStyle(el).lineHeight) : NaN;
    if (Number.isFinite(lh)) line = Math.max(line, lh);
  } catch { /* no style: keep the cursor height */ }
  const probe = (down ? c.bottom + line * 0.75 : c.top - line * 0.75) - base;
  const step = g.height + g.gap;
  const k = Math.floor(probe / step);
  const inPage = probe - k * step;
  const inGap = inPage > g.height - g.bottom || inPage < g.top;
  if (!inGap) return false; // within the same page: let the browser handle it

  let target: number;
  if (down) target = (inPage < g.top ? k : k + 1) * step + g.top + line / 2;
  else target = (inPage > g.height - g.bottom ? k : k - 1) * step + g.height - g.bottom - line / 2;
  if (target < 0) return false;

  const x = goal && goal.pos === head ? goal.x : c.left;
  // posAtCoords only sees what's on screen: first scroll the target line into view
  const scroller = scrollerOf(view.dom);
  const y = base + target;
  if (scroller && (y < 80 || y > window.innerHeight - 40)) scroller.scrollTop += y - window.innerHeight / 2;
  const at = view.posAtCoords({ left: x, top: view.dom.getBoundingClientRect().top + target });
  if (!at) return false;
  const next = extend ? TextSelection.create(view.state.doc, sel.anchor, at.pos) : TextSelection.create(view.state.doc, at.pos);
  view.dispatch(view.state.tr.setSelection(next).scrollIntoView());
  goal = { x, pos: at.pos };
  return true;
}

function relayout(view: EditorView, storage: PaginationStorage) {
  const g = storage.geometry;
  const dom = view.dom as HTMLElement;
  const current = paginationKey.getState(view.state);
  if (!g) {
    if (current && current.find().length) view.dispatch(view.state.tr.setMeta(paginationKey, DecorationSet.empty).setMeta("addToHistory", false));
    dom.style.minHeight = "";
    storage.onPages?.(0);
    return;
  }

  // Measure without separators: they're hidden with styles only (neither the text nor the editor is touched) and
  // shown again within the same task, so the text is never visible without pages.
  const host = dom.closest(".paged");
  const scroller = scrollerOf(dom);
  const scrollTop = scroller?.scrollTop ?? 0;
  host?.classList.add("is-measuring");
  let result: ReturnType<typeof paginate>;
  try { result = paginate(dom, g); } finally { host?.classList.remove("is-measuring"); }
  const { pages, breaks } = result;

  // Document position of each top-level block
  const blockPos = new Map<Node, number>();
  view.state.doc.forEach((_node, offset) => {
    const el = view.nodeDOM(offset);
    if (el) blockPos.set(el, offset);
  });
  const decorations: Decoration[] = [];
  breaks.forEach((b, i) => {
    const h = Math.round(b.height);
    if (b.kind === "block") {
      const pos = blockPos.get(b.el);
      if (pos === undefined) return;
      decorations.push(Decoration.widget(pos, () => gap("div", h, false), { side: -1, key: `pb${i}-${h}`, ignoreSelection: true }));
    } else {
      let pos: number;
      try { pos = view.posAtDOM(b.node, b.offset); } catch { return; }
      decorations.push(Decoration.widget(pos, () => gap("span", h, b.midWord), { side: -1, key: `pi${i}-${h}-${b.midWord ? 1 : 0}`, ignoreSelection: true }));
    }
  });
  // The editor is only touched if some break changed (usually not when typing within a line)
  const before = current ? current.find() : [];
  const same = before.length === decorations.length
    && before.every((d, i) => d.from === decorations[i].from && d.spec.key === decorations[i].spec.key);
  if (!same) {
    view.dispatch(view.state.tr.setMeta(paginationKey, DecorationSet.create(view.state.doc, decorations)).setMeta("addToHistory", false));
  }
  dom.style.minHeight = `${pages * (g.height + g.gap) - g.gap}px`;
  if (scroller && scroller.scrollTop !== scrollTop) scroller.scrollTop = scrollTop;
  storage.onPages?.(pages);
}

/** Separator between two pages. If it splits a word, it leaves the hyphen at the end of the previous page. */
function gap(tag: "div" | "span", height: number, hyphen: boolean): HTMLElement {
  const el = document.createElement(tag);
  el.className = tag === "div" ? "page-gap page-gap--block" : "page-gap";
  el.contentEditable = "false";
  el.setAttribute("aria-hidden", "true");
  if (tag === "div") {
    el.style.height = `${height}px`;
    return el;
  }
  const space = document.createElement("span");
  space.className = "page-gap__space";
  space.style.height = `${height}px`;
  if (hyphen) {
    const dash = document.createElement("span");
    dash.className = "page-gap__hyphen";
    dash.textContent = "‐";
    el.append(dash);
  }
  el.append(space);
  el.className = "page-gap page-gap--inline";
  return el;
}
