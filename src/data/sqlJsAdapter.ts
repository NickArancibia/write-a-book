import type { Database } from "sql.js";
import type { SqlDb } from "./sqlDb";

/**
 * Wraps a sql.js database with the same interface as the Tauri SQL plugin.
 * Used by the browser preview, the tests and the command-line migration script.
 */
export function sqlJsAdapter(db: Database): SqlDb {
  // Parameters $1, $2… are passed by name so their order in the query doesn't matter
  const bind = (params?: unknown[]) =>
    Object.fromEntries((params ?? []).map((v, i) => [`$${i + 1}`, v === undefined ? null : v])) as Record<string, number | string | null>;
  return {
    async select<T>(query: string, params?: unknown[]) {
      const stmt = db.prepare(query);
      stmt.bind(bind(params));
      const rows: unknown[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      stmt.free();
      return rows as T;
    },
    async execute(query: string, params?: unknown[]) {
      if (params?.length) {
        const stmt = db.prepare(query);
        stmt.bind(bind(params));
        stmt.step();
        stmt.free();
      } else {
        db.run(query);
      }
      return {};
    },
    async close() { return true; },
  };
}
