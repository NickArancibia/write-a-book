import { useCallback, useRef, useState } from "react";
import type { Region } from "../model/types";

/**
 * Undo / redo of a map's regions. `regions` is the map's current list; every step stores a full copy.
 * `commit` replaces the regions saving an undo step; `snapshot` saves the step before a change made elsewhere
 * (adding or splitting regions through the store).
 */
export function useMapHistory(mapId: string, regions: Region[], setMapRegions: (mapId: string, next: Region[]) => void) {
  const history = useRef<{ past: Region[][]; future: Region[][] }>({ past: [], future: [] });
  const [, bump] = useState(0);

  const commit = useCallback((next: Region[]) => {
    history.current.past.push(regions);
    history.current.future = [];
    if (history.current.past.length > 100) history.current.past.shift();
    setMapRegions(mapId, next);
    bump((n) => n + 1);
  }, [regions, mapId, setMapRegions]);

  const snapshot = () => { history.current.past.push(regions); history.current.future = []; bump((n) => n + 1); };

  const undo = useCallback(() => {
    const prev = history.current.past.pop();
    if (!prev) return;
    history.current.future.push(regions);
    setMapRegions(mapId, prev);
    bump((n) => n + 1);
  }, [regions, mapId, setMapRegions]);

  const redo = useCallback(() => {
    const next = history.current.future.pop();
    if (!next) return;
    history.current.past.push(regions);
    setMapRegions(mapId, next);
    bump((n) => n + 1);
  }, [regions, mapId, setMapRegions]);

  const reset = () => { history.current = { past: [], future: [] }; };

  return {
    commit, snapshot, undo, redo, reset,
    canUndo: history.current.past.length > 0,
    canRedo: history.current.future.length > 0,
  };
}
