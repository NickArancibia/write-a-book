import Database from "@tauri-apps/plugin-sql";
import { backUp } from "./backups";
import { migrate, storedVersion } from "./migrations";
import type { SqlDb } from "./sqlDb";

export type { SqlDb } from "./sqlDb";

/**
 * Each project is a single SQLite file (.wab extension). Its schema and stored values are brought
 * up to date on open (see migrations.ts).
 *
 * Note: the plugin uses a connection pool, so we do NOT use explicit
 * transactions or rely on per-connection PRAGMAs (foreign_keys). Cascading
 * deletes are handled in code (see repo.ts).
 */

let current: SqlDb | null = null;
let devFactory: ((path: string) => Promise<SqlDb>) | null = null;

/** Development only: use another database (sql.js in the browser) instead of the Tauri plugin. */
export function setDevDatabaseFactory(factory: (path: string) => Promise<SqlDb>) {
  devFactory = factory;
}

export function db(): SqlDb {
  if (!current) throw new Error("No project is open");
  return current;
}

export async function openDatabase(path: string): Promise<void> {
  await closeDatabase();
  const d: SqlDb = devFactory ? await devFactory(path) : await Database.load(`sqlite:${path}`);
  try {
    // A copy of how it was left last time, before updating anything (a new file has nothing to copy)
    if ((await storedVersion(d)) > 0) await backUp(d, path);
    await migrate(d);
  } catch (err) {
    await d.close();
    throw err;
  }
  current = d;
}

export async function closeDatabase(): Promise<void> {
  if (current) {
    const d = current;
    current = null;
    await d.close();
  }
}
