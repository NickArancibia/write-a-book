/* ---- Autosave: each change is scheduled and written 400 ms later ----
   Shared infrastructure for every slice: the queue of pending writes (`schedule`, `saveMeta`, `fail`),
   the save slice (`saveState`, `lastError`, `flush`) and small list helpers. */

import { backUpIfDue } from "../data/backups";
import { db } from "../data/db";
import * as repo from "../data/repo";
import type { MetaKey } from "../data/metaKeys";
import { flushAllEditors } from "../editor/pendingEdits";
import { nowIso } from "../lib/time";
import type { GetState, SaveQueue, SaveSlice, SetState, SliceCreator } from "./types";

const SAVE_DELAY = 400;

/** Applies `patch` to the item with that id and stamps `updatedAt`; returns the new list and the updated item. */
export function patchById<T extends { id: string; updatedAt: string }>(list: T[], id: string, patch: Partial<NoInfer<T>>): [T[], T | undefined] {
  let updated: T | undefined;
  const next = list.map((x) => (x.id === id ? (updated = { ...x, ...patch, updatedAt: nowIso() }) : x));
  return [next, updated];
}
const pending = new Map<string, () => Promise<void>>();
let timer: ReturnType<typeof setTimeout> | null = null;

export function createSaveQueue(set: SetState, get: GetState): SaveQueue {
  const schedule = (key: string, job: () => Promise<void>) => {
    pending.set(key, job);
    set({ saveState: "pending" });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void get().flush(), SAVE_DELAY);
  };

  /** Saves a project-wide value (JSON in the `meta` table) with the autosave. */
  const saveMeta = (key: MetaKey, value: unknown) => schedule(`meta:${key}`, () => repo.setMeta(key, JSON.stringify(value)));

  const fail = (err: unknown) => {
    console.error(err);
    set({ saveState: "error", lastError: String(err) });
  };

  return { schedule, saveMeta, fail, pending };
}

export const createSaveSlice: SliceCreator<SaveSlice> = (set, get, { fail }) => ({
  saveState: "saved",
  lastError: null,

  async flush() {
    flushAllEditors(); // what the editors haven't delivered yet
    if (timer) { clearTimeout(timer); timer = null; }
    const jobs = [...pending.values()];
    pending.clear();
    if (jobs.length === 0) return;
    try {
      for (const job of jobs) await job();
      if (pending.size === 0) set({ saveState: "saved" });
      const { project } = get();
      if (project) backUpIfDue(db(), project.path);
    } catch (err) { fail(err); }
  },
});
