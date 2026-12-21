import type { SqlDb } from "./sqlDb";

/**
 * Schema and data migrations, applied in order based on `PRAGMA user_version`.
 * A migration is a list of SQL statements or a function (for changes that need to read JSON).
 *
 * Rules: never edit a migration that already shipped (projects already ran it); add a new one.
 * Function migrations must be idempotent (if the app closes halfway, they run again on the next open)
 * and must use literal values, not the app's constants: those can change later, an old migration can't.
 */
type Migration = string[] | ((d: SqlDb) => Promise<void>);

/* ---------- v6: stored values in English ---------- */

const ENTITY_TYPES_V6: Record<string, string> = {
  personaje: "character", grupo: "group", lugar: "place", faccion: "faction", evento: "event", objeto: "item",
};
const FIELD_KEYS_V6: Record<string, string> = {
  rol: "role", edad: "age", apariencia: "appearance", personalidad: "personality", motivacion: "motivation",
  trasfondo: "backstory", arco: "arc", tipo: "kind", descripcion: "description", dinamica: "dynamics",
  gobierno: "government", geografia: "geography", sociedad: "society", historia: "history", lider: "leader",
  objetivo: "goal", fecha: "date", lugar: "location", consecuencias: "consequences", origen: "origin",
  importancia: "significance", icono: "icon",
};
const RELATION_KINDS_V6: Record<string, string> = {
  progenitor: "parent", pareja: "partner", hermano: "sibling", senor: "liege", amigo: "friend", aliado: "ally",
  enemigo: "enemy", otro: "other", vive: "lives_in", gobierna: "rules", nacio: "born_in", visita: "visits",
  participa: "participant", aparece_en: "appears_in", tambien_en: "also_in",
};
const DOC_STATUS_V6: Record<string, string> = { borrador: "draft" };
const PAGE_SIZES_V6: Record<string, string> = { bolsillo: "pocket", novela: "novel" };

/** Renames the keys of an entry's fields JSON (unknown keys stay as they are). Exported for tests. */
export function renameFieldKeysV6(json: string): string {
  let fields: Record<string, unknown>;
  try { fields = JSON.parse(json || "{}"); } catch { return json; }
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return json;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    const key = FIELD_KEYS_V6[k] ?? k;
    if (!(key in out) || FIELD_KEYS_V6[k] === undefined) out[key] = v;
  }
  return JSON.stringify(out);
}

async function toEnglishValues(d: SqlDb) {
  const entities = await d.select<{ id: string; type: string; fields: string }[]>("SELECT id, type, fields FROM entities");
  for (const e of entities) {
    const type = ENTITY_TYPES_V6[e.type] ?? e.type;
    const fields = renameFieldKeysV6(e.fields);
    if (type !== e.type || fields !== e.fields) {
      await d.execute("UPDATE entities SET type = $1, fields = $2 WHERE id = $3", [type, fields, e.id]);
    }
  }
  for (const [from, to] of Object.entries(RELATION_KINDS_V6)) {
    await d.execute("UPDATE relations SET kind = $1 WHERE kind = $2", [to, from]);
  }
  for (const [from, to] of Object.entries(DOC_STATUS_V6)) {
    await d.execute("UPDATE documents SET status = $1 WHERE status = $2", [to, from]);
  }
  for (const [from, to] of Object.entries(ENTITY_TYPES_V6)) {
    await d.execute("UPDATE folders SET scope = $1 WHERE scope = $2", [`entity:${to}`, `entity:${from}`]);
  }
  const rows = await d.select<{ value: string }[]>("SELECT value FROM meta WHERE key = 'bookFormat'");
  if (rows[0]) {
    try {
      const format = JSON.parse(rows[0].value) as { page?: string };
      if (format.page && PAGE_SIZES_V6[format.page]) {
        format.page = PAGE_SIZES_V6[format.page];
        await d.execute("UPDATE meta SET value = $1 WHERE key = 'bookFormat'", [JSON.stringify(format)]);
      }
    } catch { /* unreadable format: the app falls back to the default one */ }
  }
}

/* ---------- All migrations ---------- */

export const MIGRATIONS: Migration[] = [
  // v1: entities, documents (notes / manuscript) and relations
  [
    `CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE entities (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      parent_id TEXT,
      fields TEXT NOT NULL DEFAULT '{}',
      notes TEXT NOT NULL DEFAULT '',
      notes_format TEXT NOT NULL DEFAULT 'markdown',
      color TEXT,
      sort REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX idx_entities_type ON entities(type)`,
    `CREATE TABLE documents (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      parent_id TEXT,
      title TEXT NOT NULL DEFAULT '',
      format TEXT NOT NULL DEFAULT 'rich',
      content TEXT NOT NULL DEFAULT '',
      synopsis TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT '',
      sort REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX idx_documents_kind ON documents(kind)`,
    `CREATE TABLE relations (
      id TEXT PRIMARY KEY,
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT ''
    )`,
  ],
  // v2: maps and regions (each region is a Place entity drawn on a map)
  [
    `CREATE TABLE maps (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      place_id TEXT,
      background TEXT NOT NULL DEFAULT '',
      width REAL NOT NULL DEFAULT 1600,
      height REAL NOT NULL DEFAULT 1000,
      sort REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE map_regions (
      id TEXT PRIMARY KEY,
      map_id TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      points TEXT NOT NULL DEFAULT '[]',
      color TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE INDEX idx_regions_map ON map_regions(map_id)`,
    `CREATE INDEX idx_relations_from ON relations(from_id)`,
    `CREATE INDEX idx_relations_to ON relations(to_id)`,
  ],
  // v3: besides areas, point places (cities, fortresses…) and lines (rivers, roads)
  [
    `ALTER TABLE map_regions ADD COLUMN shape TEXT NOT NULL DEFAULT 'area'`,
  ],
  // v4: sidebar folders (single level) for entities, notes and maps
  [
    `CREATE TABLE folders (
      id TEXT PRIMARY KEY,
      scope TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      sort REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `ALTER TABLE entities ADD COLUMN folder_id TEXT`,
    `ALTER TABLE documents ADD COLUMN folder_id TEXT`,
    `ALTER TABLE maps ADD COLUMN folder_id TEXT`,
  ],
  // v5: free text labels on the map (regions with shape "text", no place)
  [
    `ALTER TABLE map_regions ADD COLUMN text TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE map_regions ADD COLUMN props TEXT NOT NULL DEFAULT ''`,
  ],
  // v6: stored values in English (entry types, field keys, relation kinds, chapter status, folder scopes, page size)
  toEnglishValues,
  // v7: free pages in books (dedications, "Part I"…) and pages without their number
  [
    `ALTER TABLE documents ADD COLUMN chapter_type TEXT NOT NULL DEFAULT 'chapter'`,
    `ALTER TABLE documents ADD COLUMN page_numbers INTEGER NOT NULL DEFAULT 1`,
  ],
  // v8: comments in the chapters (a new mark in the texts). Nothing to change; it only makes earlier versions,
  // which would show a chapter with comments as empty, refuse the file
  [],
];

/** The file was saved by a newer version of the app: opening it with this one could lose what it doesn't know about. */
export class NewerFileError extends Error {}

/** Version of a database (0 = just created). Throws `NewerFileError` if it's from a later version of the app. */
export async function storedVersion(d: SqlDb): Promise<number> {
  const rows = await d.select<{ user_version: number }[]>("PRAGMA user_version");
  const version = rows[0]?.user_version ?? 0;
  if (version > MIGRATIONS.length) throw new NewerFileError(`File version ${version}, this app knows up to ${MIGRATIONS.length}`);
  return version;
}

/** Brings a database up to the latest version. Throws `NewerFileError` (without touching it) if it's from a later one. */
export async function migrate(d: SqlDb) {
  let version = await storedVersion(d);
  while (version < MIGRATIONS.length) {
    const step = MIGRATIONS[version];
    if (typeof step === "function") await step(d);
    else for (const stmt of step) await d.execute(stmt);
    version += 1;
    await d.execute(`PRAGMA user_version = ${version}`);
  }
}
