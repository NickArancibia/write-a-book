/* Documents slice: notes, books and chapters (metadata and content), the base book format
   and the daily writing goal (fed by `writeChapter`). */

import { currentDict } from "../i18n";
import * as repo from "../data/repo";
import { MetaKey } from "../data/metaKeys";
import type { DocMeta } from "../model/types";
import { DEFAULT_BOOK_FORMAT } from "../editor/bookFormat";
import { EMPTY_WRITING, addWords, configure, writingDay } from "../model/writing";
import { forgetFresh, freshToSave, takeWritten } from "../editor/freshText";
import { insertNear } from "../model/ordering";
import { nowIso } from "../lib/time";
import { patchById } from "./saveQueue";
import { screenFor } from "./screen";
import type { DocumentsSlice, SliceCreator } from "./types";
import { ChapterType, DocKind, TextFormat } from "../model/documents";

export const createDocumentsSlice: SliceCreator<DocumentsSlice> = (set, get, { schedule, saveMeta, fail, pending }) => ({
  docs: [],
  contents: {},
  bookFormat: DEFAULT_BOOK_FORMAT,
  writing: EMPTY_WRITING,

  async createDoc(kind, title, parentId = null, chapterType) {
    try {
      const d = await repo.insertDocument(kind, title, TextFormat.Rich, parentId, "", undefined, chapterType);
      const docs = [...get().docs, d];
      set({ docs, contents: { ...get().contents, [d.id]: "" } });
      const screen = screenFor({ kind: "doc", id: d.id }, docs);
      get().select(screen?.kind === "manuscript" ? { ...screen, fresh: true } : screen);
      return d.id;
    } catch (err) { fail(err); return null; }
  },

  async importBook(title, sections) {
    const book = await repo.insertDocument(DocKind.Book, title, TextFormat.Rich);
    const docs = [book];
    const contents: Record<string, string> = { [book.id]: "" };
    try {
      for (const s of sections) {
        const content = s.doc ? JSON.stringify(s.doc) : "";
        const d = await repo.insertDocument(DocKind.Chapter, s.title, TextFormat.Rich, book.id, content, undefined, s.free ? ChapterType.FreePage : ChapterType.Chapter);
        docs.push(d);
        contents[d.id] = content;
      }
    } catch (err) {
      await repo.removeDocument(book.id); // not half a book
      throw err;
    }
    set({ docs: [...get().docs, ...docs], contents: { ...get().contents, ...contents } });
    get().select({ kind: "doc", id: book.id });
  },

  setWritingGoal(patch) {
    const w = get().writing;
    const next = configure(w, patch, writingDay(new Date(), w.dayEnd));
    set({ writing: next });
    saveMeta(MetaKey.Writing, next);
  },

  setBookFormat(patch) {
    const next = { ...get().bookFormat, ...patch };
    set({ bookFormat: next });
    saveMeta(MetaKey.BookFormat, next);
  },

  moveDoc(id, refId, position) {
    const all = get().docs;
    const moving = all.find((d) => d.id === id);
    const ref = all.find((d) => d.id === refId);
    if (!moving || !ref || moving.kind !== ref.kind || id === refId) return;
    const siblings = insertNear(
      all.filter((d) => d.kind === moving.kind && d.parentId === ref.parentId && d.id !== id).sort((a, b) => a.sort - b.sort),
      refId, moving, position,
    );
    const order = new Map(siblings.map((d, i) => [d.id, i + 1]));
    const changed: DocMeta[] = [];
    const docs = all.map((d) => {
      const sort = order.get(d.id);
      if (sort === undefined || (sort === d.sort && d.parentId === ref.parentId)) return d;
      const next = { ...d, sort, parentId: ref.parentId };
      changed.push(next);
      return next;
    }).sort((a, b) => a.sort - b.sort);
    set({ docs });
    for (const d of changed) schedule(`docmeta:${d.id}`, () => repo.saveDocMeta(d));
  },

  async duplicateDoc(id) {
    const d = get().docs.find((x) => x.id === id);
    if (!d) return;
    try {
      await get().flush();
      const inserted = await repo.insertDocument(d.kind, `${d.title}${currentDict().common.copySuffix}`, d.format, d.parentId, get().contents[id] ?? "", d.sort + 0.001, d.chapterType);
      const copy = { ...inserted, folderId: d.folderId ?? null, pageNumbers: d.pageNumbers };
      if (copy.folderId || !copy.pageNumbers) await repo.saveDocMeta(copy);
      set({
        docs: [...get().docs, copy].sort((a, b) => a.sort - b.sort),
        contents: { ...get().contents, [copy.id]: get().contents[id] ?? "" },
      });
      get().select({ kind: "doc", id: copy.id });
    } catch (err) { fail(err); }
  },

  updateDocMeta(id, patch) {
    const [docs, updated] = patchById(get().docs, id, patch);
    if (!updated) return;
    set({ docs });
    schedule(`docmeta:${id}`, () => repo.saveDocMeta(updated));
  },

  updateDocContent(id, content) {
    const stamp = nowIso();
    set({
      contents: { ...get().contents, [id]: content },
      docs: get().docs.map((d) => (d.id === id ? { ...d, updatedAt: stamp } : d)),
    });
    schedule(`doccontent:${id}`, () => repo.saveDocContent(id, content));
  },

  writeChapter(id, content) {
    const { day, words } = takeWritten(id);
    if (words) {
      const next = addWords(get().writing, day, words);
      set({ writing: next });
      saveMeta(MetaKey.Writing, next);
    }
    saveMeta(MetaKey.FreshText, freshToSave());
    get().updateDocContent(id, content);
  },

  async deleteDoc(id) {
    try {
      for (const key of [...pending.keys()]) if (key.endsWith(`:${id}`)) pending.delete(key);
      await repo.removeDocument(id);
      const [all, contents] = await Promise.all([repo.listDocuments(), repo.loadAllDocContents()]);
      const sel = get().selection;
      const open = sel?.kind === "doc" ? sel.id : sel?.kind === "manuscript" ? sel.book : null;
      const stillThere = open === null || all.some((d) => d.id === open);
      // Links to deleted documents (e.g. an event that appeared in that chapter)
      const gone = new Set(get().docs.filter((d) => !all.some((x) => x.id === d.id)).map((d) => d.id));
      set({
        docs: all, contents, selection: stillThere ? sel : null,
        relations: get().relations.filter((r) => !gone.has(r.fromId) && !gone.has(r.toId)),
      });
      // What was written today in a deleted chapter is deleted too
      const w = get().writing;
      const today = writingDay(new Date(), w.dayEnd);
      const words = forgetFresh(gone, today);
      if (words) {
        const writing = addWords(w, today, -words);
        set({ writing });
        saveMeta(MetaKey.Writing, writing);
        saveMeta(MetaKey.FreshText, freshToSave());
      }
    } catch (err) { fail(err); }
  },
});
