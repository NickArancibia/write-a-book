import { db } from "./db";
import type { MetaKey } from "./metaKeys";
import { nowIso } from "../lib/time";
import type { EntityType } from "../model/entities";
import { ChapterType, TextFormat, type DocKind, type DocStatus } from "../model/documents";
import type { RelationKind } from "../model/relations";
import {
  DEFAULT_MAP_SIZE, DEFAULT_TEXT_PROPS, RegionShape,
  type DocMeta, type Entity, type Folder, type FolderScope, type MapMeta, type Region, type Relation, type TextProps,
} from "../model/types";

export const newId = () => crypto.randomUUID();

/* ---------- meta ---------- */

export async function getMeta(key: MetaKey): Promise<string | null> {
  const rows = await db().select<{ value: string }[]>("SELECT value FROM meta WHERE key = $1", [key]);
  return rows[0]?.value ?? null;
}

export async function setMeta(key: MetaKey, value: string) {
  await db().execute(
    "INSERT INTO meta (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value],
  );
}

/* ---------- entities ---------- */

interface EntityRow {
  id: string; type: string; name: string; parent_id: string | null; fields: string;
  notes: string; notes_format: string; sort: number; folder_id?: string | null; created_at: string; updated_at: string;
}

const toEntity = (r: EntityRow): Entity => ({
  id: r.id,
  type: r.type as EntityType,
  name: r.name,
  parentId: r.parent_id,
  fields: safeJson(r.fields),
  notes: r.notes,
  notesFormat: r.notes_format === "rich" ? TextFormat.Rich : TextFormat.Markdown,
  sort: r.sort ?? 0,
  folderId: r.folder_id ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

function safeJson(s: string): Record<string, string> {
  try { return JSON.parse(s) ?? {}; } catch { return {}; }
}

export async function listEntities(): Promise<Entity[]> {
  const rows = await db().select<EntityRow[]>("SELECT * FROM entities");
  return rows.map(toEntity);
}

export async function insertEntity(
  type: EntityType, name = "", parentId: string | null = null,
  init: { fields?: Record<string, string>; notes?: string; sort?: number; folderId?: string | null } = {},
): Promise<Entity> {
  const e: Entity = {
    id: newId(), type, name, parentId, fields: init.fields ?? {}, notes: init.notes ?? "", notesFormat: TextFormat.Rich,
    sort: init.sort ?? 0, folderId: init.folderId ?? null, createdAt: nowIso(), updatedAt: nowIso(),
  };
  await db().execute(
    `INSERT INTO entities (id, type, name, parent_id, fields, notes, notes_format, sort, created_at, updated_at, folder_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [e.id, e.type, e.name, e.parentId, JSON.stringify(e.fields), e.notes, e.notesFormat, e.sort, e.createdAt, e.updatedAt, e.folderId],
  );
  return e;
}

export async function saveEntity(e: Entity) {
  await db().execute(
    `UPDATE entities SET name = $2, parent_id = $3, fields = $4, notes = $5, notes_format = $6, sort = $7, updated_at = $8,
     folder_id = $9 WHERE id = $1`,
    [e.id, e.name, e.parentId, JSON.stringify(e.fields), e.notes, e.notesFormat, e.sort, e.updatedAt, e.folderId ?? null],
  );
}

export async function removeEntity(id: string) {
  await db().execute("DELETE FROM map_regions WHERE entity_id = $1", [id]);
  await db().execute("UPDATE entities SET parent_id = NULL WHERE parent_id = $1", [id]);
  await db().execute("DELETE FROM relations WHERE from_id = $1 OR to_id = $1", [id]);
  await db().execute("DELETE FROM entities WHERE id = $1", [id]);
}

/* ---------- documents ---------- */

interface DocRow {
  id: string; kind: string; parent_id: string | null; title: string; format: string; status?: string; synopsis?: string;
  chapter_type?: string; page_numbers?: number; content?: string; sort: number; folder_id?: string | null; created_at: string; updated_at: string;
}

const toDocMeta = (r: DocRow): DocMeta => ({
  id: r.id,
  kind: r.kind as DocKind,
  parentId: r.parent_id,
  title: r.title,
  format: r.format === "markdown" ? TextFormat.Markdown : TextFormat.Rich,
  status: (r.status ?? "") as DocStatus,
  synopsis: r.synopsis ?? "",
  chapterType: r.chapter_type === ChapterType.FreePage ? ChapterType.FreePage : ChapterType.Chapter,
  pageNumbers: r.page_numbers !== 0,
  sort: r.sort,
  folderId: r.folder_id ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export async function listDocuments(): Promise<DocMeta[]> {
  const rows = await db().select<DocRow[]>(
    "SELECT id, kind, parent_id, title, format, status, synopsis, chapter_type, page_numbers, sort, folder_id, created_at, updated_at FROM documents ORDER BY sort",
  );
  return rows.map(toDocMeta);
}

export async function loadAllDocContents(): Promise<Record<string, string>> {
  const rows = await db().select<{ id: string; content: string }[]>("SELECT id, content FROM documents");
  return Object.fromEntries(rows.map((r) => [r.id, r.content]));
}

export async function insertDocument(
  kind: DocKind, title: string, format: "markdown" | "rich", parentId: string | null = null, content = "",
  sort?: number, chapterType: ChapterType = ChapterType.Chapter,
): Promise<DocMeta> {
  const rows = await db().select<{ m: number | null }[]>("SELECT MAX(sort) AS m FROM documents");
  const d: DocMeta = {
    id: newId(), kind, parentId, title, format, status: "", synopsis: "", chapterType, pageNumbers: true,
    sort: sort ?? (rows[0]?.m ?? 0) + 1, createdAt: nowIso(), updatedAt: nowIso(),
  };
  await db().execute(
    `INSERT INTO documents (id, kind, parent_id, title, format, content, chapter_type, sort, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [d.id, d.kind, d.parentId, d.title, d.format, content, d.chapterType, d.sort, d.createdAt, d.updatedAt],
  );
  return d;
}

export async function saveDocMeta(d: DocMeta) {
  await db().execute(
    "UPDATE documents SET title = $2, parent_id = $3, format = $4, sort = $5, updated_at = $6, status = $7, synopsis = $8, folder_id = $9, chapter_type = $10, page_numbers = $11 WHERE id = $1",
    [d.id, d.title, d.parentId, d.format, d.sort, d.updatedAt, d.status, d.synopsis, d.folderId ?? null, d.chapterType, d.pageNumbers ? 1 : 0],
  );
}

export async function saveDocContent(id: string, content: string) {
  await db().execute("UPDATE documents SET content = $2, updated_at = $3 WHERE id = $1", [id, content, nowIso()]);
}

export async function setDocKind(id: string, kind: DocKind) {
  await db().execute("UPDATE documents SET kind = $2 WHERE id = $1", [id, kind]);
}

export async function removeDocument(id: string) {
  const children = await db().select<{ id: string }[]>("SELECT id FROM documents WHERE parent_id = $1", [id]);
  for (const c of children) await removeDocument(c.id);
  await db().execute("DELETE FROM relations WHERE from_id = $1 OR to_id = $1", [id]);
  await db().execute("DELETE FROM documents WHERE id = $1", [id]);
}

/* ---------- folders (sidebar) ---------- */

export async function listFolders(): Promise<Folder[]> {
  const rows = await db().select<{ id: string; scope: string; name: string; sort: number }[]>("SELECT id, scope, name, sort FROM folders");
  return rows.map((r) => ({ id: r.id, scope: r.scope as FolderScope, name: r.name, sort: r.sort }));
}

export async function saveFolder(f: Folder) {
  await db().execute(
    `INSERT INTO folders (id, scope, name, sort, created_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, sort = excluded.sort`,
    [f.id, f.scope, f.name, f.sort, nowIso()],
  );
}

export async function removeFolder(id: string) {
  await db().execute("UPDATE entities SET folder_id = NULL WHERE folder_id = $1", [id]);
  await db().execute("UPDATE documents SET folder_id = NULL WHERE folder_id = $1", [id]);
  await db().execute("UPDATE maps SET folder_id = NULL WHERE folder_id = $1", [id]);
  await db().execute("DELETE FROM folders WHERE id = $1", [id]);
}

/* ---------- maps ---------- */

interface MapRow {
  id: string; name: string; place_id: string | null; background: string; width: number; height: number;
  sort: number; folder_id?: string | null; created_at: string; updated_at: string;
}

const toMap = (r: MapRow): MapMeta => ({
  id: r.id, name: r.name, placeId: r.place_id, background: r.background, width: r.width, height: r.height,
  sort: r.sort, folderId: r.folder_id ?? null, createdAt: r.created_at, updatedAt: r.updated_at,
});

export async function listMaps(): Promise<MapMeta[]> {
  return (await db().select<MapRow[]>("SELECT * FROM maps ORDER BY sort")).map(toMap);
}

export async function insertMap(name: string, sort: number): Promise<MapMeta> {
  const m: MapMeta = {
    id: newId(), name, placeId: null, background: "", ...DEFAULT_MAP_SIZE, sort, createdAt: nowIso(), updatedAt: nowIso(),
  };
  await db().execute(
    `INSERT INTO maps (id, name, place_id, background, width, height, sort, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [m.id, m.name, m.placeId, m.background, m.width, m.height, m.sort, m.createdAt, m.updatedAt],
  );
  return m;
}

export async function saveMap(m: MapMeta) {
  await db().execute(
    `UPDATE maps SET name = $2, place_id = $3, background = $4, width = $5, height = $6, sort = $7, updated_at = $8,
     folder_id = $9 WHERE id = $1`,
    [m.id, m.name, m.placeId, m.background, m.width, m.height, m.sort, m.updatedAt, m.folderId ?? null],
  );
}

/** Marks the map as modified (without rewriting the background image). */
export async function touchMap(id: string) {
  await db().execute("UPDATE maps SET updated_at = $2 WHERE id = $1", [id, nowIso()]);
}

export async function removeMap(id: string) {
  await db().execute("DELETE FROM map_regions WHERE map_id = $1", [id]);
  await db().execute("DELETE FROM maps WHERE id = $1", [id]);
}

interface RegionRow { id: string; map_id: string; entity_id: string; points: string; color: string; shape: string; text?: string; props?: string }

/** props column: the appearance of a free text, or the position of an area's name. */
function regionProps(r: Region): string {
  if (r.shape === RegionShape.Text) return r.props ? JSON.stringify(r.props) : "";
  return r.labelAt ? JSON.stringify({ labelAt: r.labelAt }) : "";
}

export async function listRegions(): Promise<Region[]> {
  const rows = await db().select<RegionRow[]>("SELECT id, map_id, entity_id, points, color, shape, text, props FROM map_regions");
  return rows.map((r) => {
    let points: [number, number][] = [];
    try { points = JSON.parse(r.points); } catch { /* corrupted region: left empty */ }
    const shape = r.shape === "point" || r.shape === "line" || r.shape === "text" ? r.shape : "area";
    const region: Region = { id: r.id, mapId: r.map_id, entityId: r.entity_id, points, color: r.color, shape };
    if (shape === "text") {
      region.text = r.text ?? "";
      let props: Partial<TextProps> = {};
      try { props = JSON.parse(r.props || "{}"); } catch { /* no stored appearance: defaults */ }
      region.props = { ...DEFAULT_TEXT_PROPS, ...props };
    } else if (r.props) {
      try {
        const extra = JSON.parse(r.props) as { labelAt?: unknown };
        if (Array.isArray(extra.labelAt) && extra.labelAt.length === 2 && extra.labelAt.every((n) => typeof n === "number")) {
          region.labelAt = extra.labelAt as [number, number];
        }
      } catch { /* no extra data */ }
    }
    return region;
  });
}

export async function upsertRegion(r: Region) {
  await db().execute(
    `INSERT INTO map_regions (id, map_id, entity_id, points, color, shape, created_at, updated_at, text, props)
     VALUES ($1, $2, $3, $4, $5, $7, $6, $6, $8, $9)
     ON CONFLICT(id) DO UPDATE SET entity_id = excluded.entity_id, points = excluded.points,
       color = excluded.color, shape = excluded.shape, updated_at = excluded.updated_at, text = excluded.text, props = excluded.props`,
    [r.id, r.mapId, r.entityId, JSON.stringify(r.points), r.color, nowIso(), r.shape, r.text ?? "", regionProps(r)],
  );
}

export async function removeRegion(id: string) {
  await db().execute("DELETE FROM map_regions WHERE id = $1", [id]);
}

/* ---------- relations (character ↔ place, and others later on) ---------- */

export async function listRelations(): Promise<Relation[]> {
  const rows = await db().select<{ id: string; from_id: string; to_id: string; kind: string; note: string }[]>(
    "SELECT * FROM relations",
  );
  return rows.map((r) => ({ id: r.id, fromId: r.from_id, toId: r.to_id, kind: r.kind as RelationKind, note: r.note }));
}

export async function upsertRelation(r: Relation) {
  await db().execute(
    `INSERT INTO relations (id, from_id, to_id, kind, note) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT(id) DO UPDATE SET from_id = excluded.from_id, to_id = excluded.to_id, kind = excluded.kind, note = excluded.note`,
    [r.id, r.fromId, r.toId, r.kind, r.note],
  );
}

export async function removeRelation(id: string) {
  await db().execute("DELETE FROM relations WHERE id = $1", [id]);
}
