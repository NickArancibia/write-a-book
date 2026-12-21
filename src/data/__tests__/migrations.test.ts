import { describe, expect, it } from "vitest";
import initSqlJs from "sql.js";
import { MIGRATIONS, NewerFileError, migrate, renameFieldKeysV6 } from "../migrations";
import { sqlJsAdapter } from "../sqlJsAdapter";
import type { SqlDb } from "../sqlDb";

/** A database at schema version `upTo` (no data), as an older app version would have left it. */
async function databaseAt(upTo: number): Promise<SqlDb> {
  const SQL = await initSqlJs();
  const d = sqlJsAdapter(new SQL.Database());
  for (let v = 0; v < upTo; v++) {
    const step = MIGRATIONS[v];
    if (typeof step === "function") await step(d);
    else for (const stmt of step) await d.execute(stmt);
  }
  await d.execute(`PRAGMA user_version = ${upTo}`);
  return d;
}

const now = "2026-01-01T00:00:00Z";

/** Project with the values a v5 app stored (in Spanish). */
async function legacyProject(): Promise<SqlDb> {
  const d = await databaseAt(5);
  const ent = (id: string, type: string, fields: Record<string, string>) =>
    d.execute(
      "INSERT INTO entities (id, type, name, fields, notes_format, created_at, updated_at) VALUES ($1, $2, $3, $4, 'rich', $5, $5)",
      [id, type, id, JSON.stringify(fields), now],
    );
  await ent("c1", "personaje", { rol: "Captain", edad: "30", motivacion: "x", custom: "kept" });
  await ent("p1", "lugar", { tipo: "City", icono: "castle" });
  await ent("e1", "evento", { fecha: "Winter", lugar: "North" });
  await ent("g1", "grupo", {});
  await ent("f1", "faccion", { lider: "Someone" });
  await ent("i1", "objeto", { importancia: "High" });
  const rel = (id: string, kind: string) =>
    d.execute("INSERT INTO relations (id, from_id, to_id, kind, note) VALUES ($1, 'a', 'b', $2, '')", [id, kind]);
  for (const [i, k] of ["progenitor", "pareja", "hermano", "senor", "otro", "vive", "participa", "aparece_en", "tambien_en"].entries()) await rel(`r${i}`, k);
  await d.execute("INSERT INTO documents (id, kind, title, status, created_at, updated_at) VALUES ('ch', 'chapter', 'One', 'borrador', $1, $1)", [now]);
  await d.execute("INSERT INTO folders (id, scope, name, created_at) VALUES ('fo', 'entity:personaje', 'Family', $1)", [now]);
  await d.execute("INSERT INTO meta (key, value) VALUES ('bookFormat', $1)", [JSON.stringify({ font: "lora", page: "bolsillo" })]);
  return d;
}

const all = <T>(d: SqlDb, q: string) => d.select<T[]>(q);

describe("v6 migration: stored values in English", () => {
  it("translates types, field keys, relation kinds, status, folder scopes and page size", async () => {
    const d = await legacyProject();
    await migrate(d);
    expect((await all<{ user_version: number }>(d, "PRAGMA user_version"))[0].user_version).toBe(MIGRATIONS.length);

    const entities = Object.fromEntries((await all<{ id: string; type: string; fields: string }>(d, "SELECT id, type, fields FROM entities")).map((e) => [e.id, e]));
    expect(Object.values(entities).map((e) => e.type).sort()).toEqual(["character", "event", "faction", "group", "item", "place"]);
    expect(JSON.parse(entities.c1.fields)).toEqual({ role: "Captain", age: "30", motivation: "x", custom: "kept" });
    expect(JSON.parse(entities.p1.fields)).toEqual({ kind: "City", icon: "castle" });
    expect(JSON.parse(entities.e1.fields)).toEqual({ date: "Winter", location: "North" });

    const kinds = (await all<{ kind: string }>(d, "SELECT kind FROM relations ORDER BY id")).map((r) => r.kind);
    expect(kinds).toEqual(["parent", "partner", "sibling", "liege", "other", "lives_in", "participant", "appears_in", "also_in"]);
    expect((await all<{ status: string }>(d, "SELECT status FROM documents"))[0].status).toBe("draft");
    expect((await all<{ scope: string }>(d, "SELECT scope FROM folders"))[0].scope).toBe("entity:character");
    expect(JSON.parse((await all<{ value: string }>(d, "SELECT value FROM meta WHERE key = 'bookFormat'"))[0].value)).toEqual({ font: "lora", page: "pocket" });
  });

  it("is idempotent (running it again changes nothing)", async () => {
    const d = await legacyProject();
    await migrate(d);
    const snapshot = async () => JSON.stringify([
      await all(d, "SELECT * FROM entities ORDER BY id"), await all(d, "SELECT * FROM relations ORDER BY id"),
      await all(d, "SELECT * FROM documents"), await all(d, "SELECT * FROM folders"), await all(d, "SELECT * FROM meta"),
    ]);
    const before = await snapshot();
    const v6 = MIGRATIONS[5];
    if (typeof v6 === "function") await v6(d);
    expect(await snapshot()).toBe(before);
  });

  it("a new project ends at the latest version", async () => {
    const d = await databaseAt(0);
    await migrate(d);
    expect((await all<{ user_version: number }>(d, "PRAGMA user_version"))[0].user_version).toBe(MIGRATIONS.length);
  });

  it("leaves unreadable or non-object field JSON alone, and English keys win over old ones", () => {
    expect(renameFieldKeysV6("not json")).toBe("not json");
    expect(renameFieldKeysV6("[1]")).toBe("[1]");
    expect(JSON.parse(renameFieldKeysV6(JSON.stringify({ tipo: "old", kind: "new" })))).toEqual({ kind: "new" });
    expect(JSON.parse(renameFieldKeysV6(JSON.stringify({ kind: "new", tipo: "old" })))).toEqual({ kind: "new" });
  });
});

describe("v7 migration: free pages", () => {
  it("existing chapters stay chapters, with their page numbers", async () => {
    const d = await databaseAt(6);
    await d.execute("INSERT INTO documents (id, kind, title, created_at, updated_at) VALUES ('ch', 'chapter', 'One', $1, $1)", [now]);
    await migrate(d);
    expect(await all(d, "SELECT chapter_type, page_numbers FROM documents")).toEqual([{ chapter_type: "chapter", page_numbers: 1 }]);
  });
});

describe("files from a newer version", () => {
  it("are refused without touching them", async () => {
    const d = await databaseAt(MIGRATIONS.length);
    await d.execute(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    await expect(migrate(d)).rejects.toThrow(NewerFileError);
    expect(await all(d, "PRAGMA user_version")).toEqual([{ user_version: MIGRATIONS.length + 1 }]);
  });
});
