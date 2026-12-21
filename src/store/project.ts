/* Project slice: open/close/rename the project (with the one-time content migrations), what is selected,
   "take me to this pending item" requests, and the Obsidian importer. */

import { restoreBackup } from "../data/backups";
import { closeDatabase, openDatabase } from "../data/db";
import * as repo from "../data/repo";
import { MetaKey } from "../data/metaKeys";
import type { DocMeta, Entity } from "../model/types";
import { EntityType, NOTES_FIELD, richFieldKeys, type FieldKey } from "../model/entities";
import { isRich, markdownToJSON, parseRich, serializeRich } from "../editor/convert";
import { removePendingFromJSON } from "../editor/pending";
import { DEFAULT_BOOK_FORMAT, parseBookFormat } from "../editor/bookFormat";
import { useLang } from "../i18n";
import { languageForNewProject } from "../model/language";
import { mergeScenes } from "../model/mergeScenes";
import { pushRecent, titleFromPath } from "../data/recentProjects";
import { parseIgnored } from "../model/grammar";
import { EMPTY_TIMELINE, parseTimeline } from "../model/timeline";
import { EMPTY_WRITING, parseWriting } from "../model/writing";
import { loadFresh } from "../editor/freshText";
import { parseDictionary } from "../editor/spellWords";
import { nameKey } from "../model/importer";
import { nowIso } from "../lib/time";
import { DocKind, TextFormat } from "../model/documents";
import { screenFor } from "./screen";
import type { ImportSummary, ProjectSlice, SliceCreator } from "./types";

/* ---- Text format ---- */

const toRich = (markdown: string) => (markdown.trim() ? serializeRich(markdownToJSON(markdown)) : "");

/**
 * One-time conversion (contentVersion 2): the plain text/Markdown of notes and long fields
 * moves to the editor format. Text written as *pensar…*, (ver si…) or TODO becomes a pending item.
 * Mutates the given arrays and saves to disk.
 */
async function migrateContent(entities: Entity[], docs: DocMeta[], contents: Record<string, string>) {
  if ((await repo.getMeta(MetaKey.ContentVersion)) === "2") return;
  for (const d of docs) {
    const c = contents[d.id] ?? "";
    if (c && !isRich(c)) {
      contents[d.id] = toRich(c);
      await repo.saveDocContent(d.id, contents[d.id]);
    }
    if (d.format !== TextFormat.Rich) {
      d.format = TextFormat.Rich;
      await repo.saveDocMeta(d);
    }
  }
  for (const e of entities) {
    let changed = false;
    for (const key of richFieldKeys(e.type)) {
      const v = key === NOTES_FIELD ? e.notes : (e.fields[key] ?? "");
      if (!v || isRich(v)) continue;
      if (key === NOTES_FIELD) e.notes = toRich(v);
      else e.fields = { ...e.fields, [key]: toRich(v) };
      changed = true;
    }
    if (changed) await repo.saveEntity(e);
  }
  await repo.setMeta(MetaKey.ContentVersion, "2");
}

export const createProjectSlice: SliceCreator<ProjectSlice> = (set, get, { schedule }) => ({
  project: null,
  selection: null,
  focus: null,
  openChapter: null,

  async openProject(path) {
    await get().flush();
    await openDatabase(path);
    let title = await repo.getMeta(MetaKey.Title);
    if (!title) {
      title = titleFromPath(path);
      await repo.setMeta(MetaKey.Title, title);
      const language = languageForNewProject(useLang.getState().lang, typeof navigator === "undefined" ? "" : navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone);
      await repo.setMeta(MetaKey.BookFormat, JSON.stringify({ ...DEFAULT_BOOK_FORMAT, language }));
    }
    const [entities, docs, contents, maps, regions, relations, folders] = await Promise.all([
      repo.listEntities(), repo.listDocuments(), repo.loadAllDocContents(),
      repo.listMaps(), repo.listRegions(), repo.listRelations(), repo.listFolders(),
    ]);
    await migrateContent(entities, docs, contents);
    // Scenes were removed: their text moves into the chapter (with a separator)
    const merged = mergeScenes(docs, contents);
    for (const [chapterId, content] of merged.chapters) { await repo.saveDocContent(chapterId, content); contents[chapterId] = content; }
    for (const sceneId of merged.removed) { await repo.removeDocument(sceneId); delete contents[sceneId]; }
    for (const sceneId of merged.orphans) await repo.setDocKind(sceneId, DocKind.Note);
    if (merged.removed.length || merged.orphans.length) {
      docs.splice(0, docs.length, ...docs
        .filter((d) => !merged.removed.includes(d.id))
        .map((d) => (merged.orphans.includes(d.id) ? { ...d, kind: DocKind.Note, parentId: null } : d)));
    }
    pushRecent({ path, title, openedAt: nowIso() });
    const bookFormat = parseBookFormat(await repo.getMeta(MetaKey.BookFormat));
    const timeline = parseTimeline(await repo.getMeta(MetaKey.Timeline));
    const dictionary = parseDictionary(await repo.getMeta(MetaKey.Dictionary));
    const grammarIgnored = parseIgnored(await repo.getMeta(MetaKey.GrammarIgnored));
    const writing = parseWriting(await repo.getMeta(MetaKey.Writing));
    loadFresh(await repo.getMeta(MetaKey.FreshText));
    set({
      project: { path, title }, entities, docs, contents, maps, regions, relations, folders, bookFormat, timeline, dictionary, grammarIgnored, writing,
      selection: null, focus: null, saveState: "saved", lastError: null,
    });
  },

  async closeProject() {
    await get().flush();
    await closeDatabase();
    set({ project: null, entities: [], docs: [], contents: {}, maps: [], regions: [], relations: [], folders: [], timeline: EMPTY_TIMELINE, dictionary: [], grammarIgnored: [], writing: EMPTY_WRITING, selection: null, focus: null });
  },

  async recoverProject(path, backup, to) {
    // Over the project that's open: it can't be in use
    if (get().project?.path === to) await get().closeProject();
    await restoreBackup(path, backup, to);
    await get().openProject(to);
  },

  renameProject(title) {
    const p = get().project;
    if (!p) return;
    set({ project: { ...p, title } });
    schedule(`meta:${MetaKey.Title}`, async () => {
      await repo.setMeta(MetaKey.Title, title);
      pushRecent({ path: p.path, title, openedAt: nowIso() });
    });
  },

  select(selection) {
    const screen = screenFor(selection, get().docs, get().selection);
    set({ selection: screen, focus: null, openChapter: screen?.kind === "manuscript" ? screen.chapter ?? null : null });
  },

  goTo(target, focus) {
    // To edit it, so never in reading
    const screen = screenFor(target, get().docs);
    set({ selection: screen, focus: { id: target.id, ...focus }, openChapter: screen?.kind === "manuscript" ? target.id : null });
  },

  setOpenChapter(id) {
    if (get().openChapter !== id) set({ openChapter: id });
  },

  clearFocus() {
    set({ focus: null });
  },

  resolvePending(target, field, pendingId) {
    const strip = (value: string) => {
      const doc = parseRich(value);
      return doc ? serializeRich(removePendingFromJSON(doc, pendingId)) : value;
    };
    if (target.kind === "doc") {
      get().updateDocContent(target.id, strip(get().contents[target.id] ?? ""));
      return;
    }
    const e = get().entities.find((x) => x.id === target.id);
    if (!e) return;
    if (field === NOTES_FIELD) get().updateEntity(e.id, { notes: strip(e.notes) });
    else get().updateEntity(e.id, { fields: { ...e.fields, [field]: strip(e.fields[field as FieldKey] ?? "") } });
  },

  async importItems(items) {
    await get().flush();
    const summary: ImportSummary = { entities: 0, notes: 0, people: 0, skipped: 0 };
    const existing = new Set(get().entities.map((e) => nameKey(e.type, e.name)));
    try {
      for (const it of items) {
        if (!it.include) continue;
        if (it.kind === "note") {
          await repo.insertDocument(DocKind.Note, it.name, "rich", null, toRich(it.content));
          summary.notes++;
        } else if (existing.has(nameKey(it.kind, it.name))) {
          summary.skipped++;
        } else {
          await repo.insertEntity(it.kind, it.name, null, { notes: toRich(it.content) });
          existing.add(nameKey(it.kind, it.name));
          summary.entities++;
        }
        if (it.kind === "note" && it.splitList) {
          for (const p of it.listedPeople) {
            const key = nameKey(EntityType.Character, p.name);
            if (existing.has(key)) { summary.skipped++; continue; }
            await repo.insertEntity(EntityType.Character, p.name, null, { fields: { role: p.role } });
            existing.add(key);
            summary.people++;
          }
        }
      }
    } finally {
      const [entities, docs, contents] = await Promise.all([
        repo.listEntities(), repo.listDocuments(), repo.loadAllDocContents(),
      ]);
      set({ entities, docs, contents });
    }
    return summary;
  },
});
