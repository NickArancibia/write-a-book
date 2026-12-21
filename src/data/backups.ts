import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "../lib/platform";
import { backupName, backupsToRemove } from "../model/backups";
import type { SqlDb } from "./sqlDb";

/**
 * Automatic copies of each project, in the app's data folder (the files are handled by src-tauri/src/backup.rs).
 * One is made on opening it (before anything in it is updated) and, while working, every so often.
 */
const EVERY_MS = 30 * 60_000;

let lastAt = 0;
let busy = false;
let devBackups: string[] = [];

/** Development only: copies to show in the browser preview, where there are no files. */
export function setDevBackups(names: string[]) {
  devBackups = names;
}

/** Copies the project as it is in its file. Never fails: without a copy the project can still be used. */
export async function backUp(d: SqlDb, project: string): Promise<void> {
  if (!isTauri || busy) return;
  busy = true;
  lastAt = Date.now();
  try {
    const path = await invoke<string>("start_backup", { project });
    // SQLite makes the copy: copying the file itself while it's in use could catch it halfway through a write
    await d.execute("VACUUM INTO $1", [path]);
    const name = backupName(new Date());
    const remove = backupsToRemove([...(await listBackups(project)), name]);
    await invoke("finish_backup", { project, name, remove });
  } catch (err) {
    console.error("Backup:", err);
  } finally {
    busy = false;
  }
}

/** After saving: another copy if the last one is old enough. */
export function backUpIfDue(d: SqlDb, project: string) {
  if (Date.now() - lastAt >= EVERY_MS) void backUp(d, project);
}

/** Names of a project's copies, oldest first (see `backupDate`). */
export const listBackups = (project: string): Promise<string[]> =>
  isTauri ? invoke<string[]>("list_backups", { project }) : Promise.resolve(devBackups);

export const restoreBackup = (project: string, name: string, to: string): Promise<void> =>
  invoke("restore_backup", { project, name, to });

/** Opening a file that isn't there would create it, empty. */
export const projectExists = (path: string): Promise<boolean> =>
  isTauri ? invoke<boolean>("project_exists", { path }) : Promise.resolve(true);
