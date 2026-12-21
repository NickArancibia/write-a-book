import initSqlJs from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";
import type { SqlDb } from "../data/sqlDb";
import { sqlJsAdapter } from "../data/sqlJsAdapter";

/**
 * Development only: in-memory SQLite (sql.js) with the same interface as the Tauri plugin.
 * Lets the preview run in a browser with real data (migrations, saving…).
 * One database per path, alive while the page is open.
 */
const instances = new Map<string, SqlDb>();

export async function sqlJsFactory(path: string): Promise<SqlDb> {
  const existing = instances.get(path);
  if (existing) return existing;
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const adapter = sqlJsAdapter(new SQL.Database());
  instances.set(path, adapter);
  (window as unknown as { __wabDevDb: SqlDb }).__wabDevDb = adapter;
  return adapter;
}
