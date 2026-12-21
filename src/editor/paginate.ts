import type { PageGeometry } from "./bookFormat";

/**
 * Where to split a text into pages. Works on the already-rendered DOM (without page separators in place):
 * walks the blocks top to bottom and, when one doesn't fit on the current page, finds the first line
 * that goes past the bottom margin. A separator goes there, exactly tall enough for that line to start at the
 * top margin of the next page.
 *
 * - "block": the whole block moves to the next page (the separator goes before the block).
 * - "inline": the paragraph is split; the separator goes inside it, before character `offset` of the text node.
 *
 * Used by the editor (turned into decorations) and to count pages off-screen.
 */
export type PageBreak =
  | { kind: "block"; el: Element; height: number }
  | { kind: "inline"; node: Text; offset: number; height: number; midWord: boolean };

export interface Pagination {
  pages: number;
  breaks: PageBreak[];
}

/** Elements that aren't part of the text (drag cursors, old separators) */
const SKIP = /(^|\s)(page-gap|ProseMirror-gapcursor|ProseMirror-dropcursor)(\s|$)/;

export function paginate(root: HTMLElement, g: PageGeometry): Pagination {
  const base = root.getBoundingClientRect().top;
  const pageTop = (k: number) => k * (g.height + g.gap);
  const contentTop = (k: number) => pageTop(k) + g.top;
  const contentBottom = (k: number) => pageTop(k) + g.height - g.bottom;

  const breaks: PageBreak[] = [];
  /** Offset of what remains to be measured: the total height of separators already decided */
  let shift = 0;
  let page = 0;
  let prev: Element | null = null;

  for (const el of Array.from(root.children)) {
    if (SKIP.test(el.className)) continue;
    const box = el.getBoundingClientRect();
    if (box.height === 0) continue;
    // Is it the first thing on the page? (then there's no point moving it whole to the next one)
    let firstOnPage = prev === null;
    let text: TextIndex | null = null;
    let from = 0;
    let lead = 0;

    for (let guard = 0; guard < 2000; guard++) {
      if (box.bottom - base + shift <= contentBottom(page) + 0.5) break;
      text ??= new TextIndex(el);
      if (guard === 0) lead = halfLeading(el);
      const limit = contentBottom(page) - shift + base;
      // First character whose line goes past the end of the page
      const i = text.first(from, (r) => r.bottom + lead > limit);
      const lineTop = i >= 0 ? text.rect(i)!.top : -1;
      const j = i >= 0 ? text.first(from, (r) => r.top >= lineTop - 1) : -1;

      if (j <= 0) {
        // No text to split, or even the first line doesn't fit: the whole block goes to the next page
        if (firstOnPage || !prev) break;
        const prevBox = prev.getBoundingClientRect();
        const prevEnd = prevBox.bottom - base + shift + parseFloat(getComputedStyle(prev).marginBottom || "0");
        breaks.push({ kind: "block", el, height: Math.max(0, contentTop(page + 1) - prevEnd) });
        page++;
        shift = contentTop(page) - (box.top - base);
        firstOnPage = true;
        continue;
      }
      if (j <= from && from > 0) break; // a line taller than the page: leave it as is
      const at = text.point(j);
      const charTop = text.rect(j)!.top - base + shift;
      const height = Math.max(0, contentTop(page + 1) + lead - charTop);
      breaks.push({ kind: "inline", node: at.node, offset: at.offset, height, midWord: text.midWord(j) });
      page++;
      shift += height;
      from = j;
      firstOnPage = true;
    }
    prev = el;
  }
  return { pages: page + 1, breaks };
}

/** Half-leading: distance between the edge of the line box and the edge of the glyphs */
function halfLeading(el: Element): number {
  const target = el.querySelector("p, h1, h2, h3, li") ?? el;
  const style = getComputedStyle(target);
  const lh = parseFloat(style.lineHeight);
  const size = parseFloat(style.fontSize);
  if (!Number.isFinite(lh) || !Number.isFinite(size)) return 0;
  // The glyph height (what a range measures) is about 1.2 times the font size
  return Math.max(0, (lh - size * 1.2) / 2);
}

/** A block's characters, in order, with their on-screen position */
class TextIndex {
  private nodes: Text[] = [];
  private starts: number[] = [];
  private total = 0;
  private range = document.createRange();
  private cache = new Map<number, DOMRect | null>();

  constructor(el: Element) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest("[contenteditable=false]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      if (!n.data.length) continue;
      this.nodes.push(n);
      this.starts.push(this.total);
      this.total += n.data.length;
    }
  }

  point(i: number): { node: Text; offset: number } {
    let lo = 0;
    let hi = this.nodes.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= i) lo = mid; else hi = mid - 1;
    }
    return { node: this.nodes[lo], offset: i - this.starts[lo] };
  }

  /** Rect of character i (or of the next rendered one: spaces at the end of a line may have none) */
  rect(i: number): DOMRect | null {
    if (this.cache.has(i)) return this.cache.get(i)!;
    let out: DOMRect | null = null;
    for (let k = i; k < Math.min(this.total, i + 8) && !out; k++) {
      const { node, offset } = this.point(k);
      this.range.setStart(node, offset);
      this.range.setEnd(node, offset + 1);
      const rects = this.range.getClientRects();
      const r = rects[rects.length - 1];
      if (r && r.height > 0) out = r;
    }
    this.cache.set(i, out);
    return out;
  }

  /** First character from `from` that satisfies `pred` (which flips from false to true only once), or -1 */
  first(from: number, pred: (r: DOMRect) => boolean): number {
    let lo = from;
    let hi = this.total;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const r = this.rect(mid);
      if (r && pred(r)) hi = mid; else lo = mid + 1;
    }
    return lo < this.total ? lo : -1;
  }

  /** Does the break fall mid-word (split by automatic hyphenation)? */
  midWord(i: number): boolean {
    if (i <= 0) return false;
    const a = this.point(i - 1);
    const b = this.point(i);
    const letter = /\p{L}/u;
    return letter.test(a.node.data[a.offset] ?? "") && letter.test(b.node.data[b.offset] ?? "");
  }
}
