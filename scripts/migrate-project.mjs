// Brings .wab project files up to the latest version without opening the app, using the app's own
// migrations (src/data/migrations.ts). The app does the same on open; this is for updating files in bulk.
//
// Usage: node scripts/migrate-project.mjs <file.wab>...
// Make a backup first. Refuses files that are open in the app (a non-empty -wal file next to them).
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import initSqlJs from "sql.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const files = process.argv.slice(2);
if (!files.length) { console.error("Usage: node scripts/migrate-project.mjs <file.wab>..."); process.exit(1); }

const vite = await createServer({ root, server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const { migrate } = await vite.ssrLoadModule("/src/data/migrations.ts");
const { sqlJsAdapter } = await vite.ssrLoadModule("/src/data/sqlJsAdapter.ts");
const SQL = await initSqlJs();

for (const file of files) {
  const wal = `${file}-wal`, shm = `${file}-shm`;
  if (existsSync(wal) && statSync(wal).size > 0) { console.error(`${file}: has unsaved changes in ${wal} (is it open in the app?). Skipped.`); continue; }
  const bytes = new Uint8Array(readFileSync(file));
  // WAL-mode header (bytes 18-19 = 2): with an empty WAL the file is complete, so read it in rollback mode (1)
  if (bytes[18] === 2 && bytes[19] === 2) { bytes[18] = 1; bytes[19] = 1; }
  const raw = new SQL.Database(bytes);
  const d = sqlJsAdapter(raw);
  const [{ user_version: before }] = await d.select("PRAGMA user_version");
  await migrate(d);
  const [{ user_version: after }] = await d.select("PRAGMA user_version");
  const [{ integrity_check: ok }] = await d.select("PRAGMA integrity_check");
  if (ok !== "ok") { console.error(`${file}: integrity check failed after migrating (${ok}). File left untouched.`); continue; }
  const tmp = join(dirname(file), `.${Date.now()}.migrating.wab`);
  writeFileSync(tmp, raw.export());
  renameSync(tmp, file);
  for (const side of [wal, shm]) if (existsSync(side)) rmSync(side);
  console.log(`${file}: v${before} → v${after}`);
}
await vite.close();
