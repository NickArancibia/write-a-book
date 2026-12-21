import { useSyncExternalStore } from "react";

/**
 * Editors save with a small delay (so the document isn't serialized on every keystroke).
 * Their "save now" callbacks are registered here (to flush them before closing the window or the project),
 * along with which ones still have undelivered changes (for the save indicator).
 */
const flushers = new Set<() => void>();
const dirty = new Set<object>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function registerFlusher(fn: () => void): () => void {
  flushers.add(fn);
  return () => flushers.delete(fn);
}

export function flushAllEditors() {
  for (const fn of [...flushers]) fn();
}

/** Marks (or unmarks) an editor as "having undelivered changes". */
export function setEditorDirty(token: object, isDirty: boolean) {
  const had = dirty.has(token);
  if (isDirty) dirty.add(token); else dirty.delete(token);
  if (had !== isDirty) notify();
}

/** Does any editor still have undelivered changes? */
export function useEditorsDirty(): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => dirty.size > 0,
  );
}
