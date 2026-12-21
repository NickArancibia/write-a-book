import type { EditorView } from "@tiptap/pm/view";

/**
 * Hand-drawn selection highlight (page view only).
 *
 * WebKitGTK paints the native selection as a block that fills all the space between the selected parts,
 * including the gap between one page and the next, and no CSS prevents it. There the native selection is made
 * transparent (styles.css) and here one rectangle per line is drawn, only over the text, in a layer
 * beneath the letters. The selection is still the browser's: copying, typing over it, etc. are unchanged.
 */
export function createSelectionPainter(view: EditorView, layer: () => HTMLElement | null) {
  let frame = 0;
  let disposed = false;

  const draw = () => {
    frame = 0;
    const el = layer();
    if (disposed || !el) return;
    const sel = view.state.selection;
    if (sel.empty || !view.hasFocus()) { if (el.firstChild) el.replaceChildren(); return; }

    let range: Range;
    try {
      const from = view.domAtPos(sel.from);
      const to = view.domAtPos(sel.to);
      range = document.createRange();
      range.setStart(from.node, from.offset);
      range.setEnd(to.node, to.offset);
    } catch { return; }

    const origin = el.getBoundingClientRect();
    const lineHeights = new Map<Element, number>();
    const lineHeight = (parent: Element, fallback: number) => {
      let lh = lineHeights.get(parent);
      if (lh === undefined) {
        lh = parseFloat(getComputedStyle(parent).lineHeight);
        if (!Number.isFinite(lh)) lh = fallback;
        lineHeights.set(parent, lh);
      }
      return lh;
    };

    const frag = document.createDocumentFragment();
    const part = document.createRange();
    const walker = document.createTreeWalker(view.dom, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest("[contenteditable=false]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      if (!range.intersectsNode(n)) continue;
      const start = n === range.startContainer ? range.startOffset : 0;
      const end = n === range.endContainer ? range.endOffset : n.length;
      if (end <= start) continue;
      part.setStart(n, start);
      part.setEnd(n, end);
      const parent = n.parentElement ?? view.dom;
      for (const r of Array.from(part.getClientRects())) {
        if (r.width < 1 || r.height < 1) continue;
        // From the glyph height to the line height, so consecutive lines touch
        const lh = Math.max(r.height, lineHeight(parent, r.height));
        const box = document.createElement("div");
        box.className = "paged__selection-box";
        box.style.left = `${r.left - origin.left}px`;
        box.style.top = `${r.top - origin.top - (lh - r.height) / 2}px`;
        box.style.width = `${r.width}px`;
        box.style.height = `${lh}px`;
        frag.append(box);
      }
    }
    el.replaceChildren(frag);
  };

  const request = () => { if (!frame && !disposed) frame = requestAnimationFrame(draw); };
  const clear = () => { const el = layer(); if (el?.firstChild) el.replaceChildren(); };
  view.dom.addEventListener("focus", request);
  view.dom.addEventListener("blur", request);
  window.addEventListener("resize", request);

  return {
    request,
    clear,
    destroy() {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      view.dom.removeEventListener("focus", request);
      view.dom.removeEventListener("blur", request);
      window.removeEventListener("resize", request);
      clear();
    },
  };
}
