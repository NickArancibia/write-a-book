/* Store types: the public types (Selection, FocusRequest, Target, ImportSummary), one interface per slice,
   and `State`, their intersection. */

import type { StoreApi } from "zustand";
import type { MetaKey } from "../data/metaKeys";
import type { DocMeta, Entity, Folder, FolderScope, MapMeta, Region, Relation } from "../model/types";
import type { RelationKind } from "../model/relations";
import type { EntityType, FieldKey } from "../model/entities";
import type { BookFormat } from "../editor/bookFormat";
import type { Timeline } from "../model/timeline";
import type { Writing } from "../model/writing";
import type { ImportItem } from "../model/importer";
import type { BookSection } from "../import/bookSections";
import type { DropPosition } from "../model/ordering";
import type { ChapterType, DocKind } from "../model/documents";

export type Selection =
  | { kind: "entity"; id: string }
  | { kind: "doc"; id: string }
  | { kind: "pending" }
  | { kind: "map"; id: string }
  | { kind: "relations"; focus?: string }
  /** Timeline; `who` filters by an entry, `book` shows a book's plot (chapter order) */
  | { kind: "timeline"; who?: string; book?: string; event?: string }
  /** A whole book: all its chapters in a row (`write`) or as an open book (`read`), starting at a chapter */
  | { kind: "manuscript"; book: string; mode: ManuscriptMode; chapter?: string; /** Just created */ fresh?: boolean }
  | null;

export type ManuscriptMode = "write" | "read";

/** "Take me to this pending item (or comment)" request: that field's editor goes to it. */
export interface FocusRequest {
  id: string;
  field: string;
  /** Id of the mark in the text */
  markId: string;
}

export type Target = { kind: "entity" | "doc"; id: string };

export interface ImportSummary {
  entities: number;
  notes: number;
  people: number;
  skipped: number;
}

export type SaveState = "saved" | "pending" | "error";

export interface SaveSlice {
  saveState: SaveState;
  lastError: string | null;
  flush: () => Promise<void>;
}

export interface ProjectSlice {
  project: { path: string; title: string } | null;
  selection: Selection;
  focus: FocusRequest | null;
  /** Chapter on screen in a book (changes while scrolling, unlike the selection, which says where it was opened) */
  openChapter: string | null;

  openProject: (path: string) => Promise<void>;
  closeProject: () => Promise<void>;
  /** Writes a backup of the project at `path` as the file `to`, and opens it */
  recoverProject: (path: string, backup: string, to: string) => Promise<void>;
  renameProject: (title: string) => void;
  /** Opens a screen (a chapter opens within its book) */
  select: (s: Selection) => void;
  setOpenChapter: (id: string | null) => void;
  goTo: (sel: Target, focus: Omit<FocusRequest, "id">) => void;
  /** Removes the pending mark (the text stays) */
  resolvePending: (target: Target, field: string, pendingId: string) => void;
  clearFocus: () => void;

  importItems: (items: ImportItem[]) => Promise<ImportSummary>;
}

export interface EntitiesSlice {
  entities: Entity[];
  /** Creates an entry and opens it (unless `open: false`); returns its id */
  createEntity: (type: EntityType, parentId?: string | null, opts?: { open?: boolean }) => Promise<string | null>;
  /** Move an entry before/after another (same type) or inside it */
  moveEntity: (id: string, refId: string | null, position: DropPosition) => void;
  duplicateEntity: (id: string) => Promise<void>;
  updateEntity: (id: string, patch: Partial<Omit<Entity, "id" | "createdAt">>) => void;
  /** Changes one field of an entry (keeps the others as they are at that moment) */
  setEntityField: (id: string, key: FieldKey, value: string) => void;
  /** Deletes the entry and everything it contains */
  deleteEntity: (id: string) => Promise<void>;
  /** Deletes several entries (and what they contain) at once */
  deleteEntities: (ids: string[]) => Promise<void>;
}

export interface DocumentsSlice {
  docs: DocMeta[];
  /** Content of each document, in memory (saved by the autosave) */
  contents: Record<string, string>;
  /** Base manuscript format */
  bookFormat: BookFormat;
  /** Daily goal and words written per day */
  writing: Writing;
  /** Changes the daily goal or the hour at which the writing day ends */
  setWritingGoal: (patch: Partial<Pick<Writing, "goal" | "dayEnd">>) => void;

  /** A free page is a chapter of type `ChapterType.FreePage` */
  createDoc: (kind: DocKind, title: string, parentId?: string | null, chapterType?: ChapterType) => Promise<string | null>;
  /** Creates a book with its chapters and free pages, and opens its page. Throws if it can't be saved. */
  importBook: (title: string, sections: BookSection[]) => Promise<void>;
  setBookFormat: (patch: Partial<BookFormat>) => void;
  moveDoc: (id: string, refId: string, position: "before" | "after") => void;
  duplicateDoc: (id: string) => Promise<void>;
  updateDocMeta: (id: string, patch: Partial<Pick<DocMeta, "title" | "format" | "parentId" | "status" | "synopsis" | "chapterType" | "pageNumbers">>) => void;
  updateDocContent: (id: string, content: string) => void;
  /** Chapter text written in the editor: besides saving it, adds what was written to the daily goal */
  writeChapter: (id: string, content: string) => void;
  deleteDoc: (id: string) => Promise<void>;
}

export interface MapsSlice {
  maps: MapMeta[];
  regions: Region[];
  /** Request for the map when it opens: place an existing location or show a region */
  mapIntent: { mapId: string; place?: string; region?: string } | null;
  openMapFor: (placeId: string) => Promise<void>;
  clearMapIntent: () => void;

  createMap: () => Promise<void>;
  updateMap: (id: string, patch: Partial<Pick<MapMeta, "name" | "background" | "width" | "height" | "placeId">>) => void;
  deleteMap: (id: string) => Promise<void>;
  moveMap: (id: string, refId: string, position: "before" | "after") => void;
  /** Replaces the geometry of a map's regions (saves only what changed) */
  setMapRegions: (mapId: string, next: Region[]) => void;
  /** Creates a region for an existing place or a new one */
  addRegion: (
    mapId: string, points: Region["points"], color: string,
    place: { id: string } | { name: string; parentId: string | null; fields?: Record<string, string> },
    shape?: Region["shape"],
  ) => Promise<Region | null>;
  /** Splits a region into parts: creates a child place per part */
  splitRegion: (regionId: string, cells: Region["points"][], prefix: string, colors: string[]) => Promise<void>;
}

export interface RelationsSlice {
  relations: Relation[];
  addRelation: (fromId: string, toId: string, kind: RelationKind) => void;
  updateRelation: (id: string, patch: Partial<Pick<Relation, "kind" | "note" | "fromId" | "toId">>) => void;
  removeRelation: (id: string) => void;
}

export interface FoldersSlice {
  /** Sidebar folders (single level, per group) */
  folders: Folder[];
  /** Creates a folder in a group ("note", "map" or "entity:<type>") and puts the given items in it */
  createFolder: (scope: FolderScope, name: string, keys: string[]) => string;
  renameFolder: (id: string, name: string) => void;
  /** Deletes the folder; its content is left loose, or deleted too */
  deleteFolder: (id: string, withContents: boolean) => Promise<void>;
  moveFolder: (id: string, refId: string, position: "before" | "after") => void;
  /** Moves items ("entity:<id>", "doc:<id>", "map:<id>") to a folder (null = loose), optionally next to another */
  relocate: (keys: string[], folderId: string | null, refKey?: string, position?: "before" | "after") => void;
}

export interface SettingsSlice {
  /** Order of the timeline's events and eras */
  timeline: Timeline;
  /** Words the spellchecker accepts in this project (besides the entry names) */
  dictionary: string[];
  addToDictionary: (word: string) => void;
  removeFromDictionary: (word: string) => void;
  /** Grammar suggestions not to show again (see `GrammarMatch.key`) */
  grammarIgnored: string[];
  ignoreGrammar: (key: string) => void;
  setTimeline: (next: Timeline) => void;
}

export type State = SaveSlice & ProjectSlice & EntitiesSlice & DocumentsSlice & MapsSlice & RelationsSlice & FoldersSlice & SettingsSlice;

export type SetState = StoreApi<State>["setState"];
export type GetState = StoreApi<State>["getState"];

/** What every slice gets from the shared save queue (see `saveQueue.ts`). */
export interface SaveQueue {
  /** Queues a write under `key` (a later job with the same key replaces it); it runs 400 ms later or on `flush()` */
  schedule: (key: string, job: () => Promise<void>) => void;
  /** Saves a project-wide value (JSON in the `meta` table) with the autosave. */
  saveMeta: (key: MetaKey, value: unknown) => void;
  /** Logs the error and shows it in the save indicator */
  fail: (err: unknown) => void;
  /** Jobs not yet written, by key (deleting an item drops its queued writes from here) */
  pending: Map<string, () => Promise<void>>;
}

export type SliceCreator<T> = (set: SetState, get: GetState, q: SaveQueue) => T;
