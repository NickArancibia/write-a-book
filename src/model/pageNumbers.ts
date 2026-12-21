/** Where each chapter falls within the book, in pages. Every chapter starts on a new page. */
export interface PageNumbers {
  /** Number of each chapter's first page (null until every chapter before it has been counted) */
  first: Record<string, number | null>;
  /** Pages in the whole book (null until every chapter has been counted) */
  total: number | null;
}

/** Numbers the chapters `ids` (in book order) from how many pages each one takes. */
export function numberPages(ids: string[], pages: Record<string, number | undefined>): PageNumbers {
  const first: PageNumbers["first"] = {};
  let total: number | null = 0;
  for (const id of ids) {
    first[id] = total === null ? null : total + 1;
    const n: number | undefined = pages[id];
    // An empty chapter still takes its page
    total = total === null || n === undefined ? null : total + Math.max(1, n);
  }
  return { first, total };
}
