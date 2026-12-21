/* The app store (zustand), built from slices. Every slice gets the same save queue, so all writes
   go through one `schedule` (400 ms) and one `flush()`. Import the store from this folder: `../store`. */

import { create } from "zustand";
import { createSaveQueue, createSaveSlice } from "./saveQueue";
import { createProjectSlice } from "./project";
import { createEntitiesSlice } from "./entities";
import { createDocumentsSlice } from "./documents";
import { createMapsSlice } from "./maps";
import { createRelationsSlice } from "./relations";
import { createFoldersSlice } from "./folders";
import { createSettingsSlice } from "./settings";
import type { State } from "./types";

export type { FocusRequest, ImportSummary, Selection, Target } from "./types";
export type { DropPosition } from "../model/ordering";

export const useApp = create<State>((set, get) => {
  const q = createSaveQueue(set, get);
  return {
    ...createProjectSlice(set, get, q),
    ...createEntitiesSlice(set, get, q),
    ...createDocumentsSlice(set, get, q),
    ...createMapsSlice(set, get, q),
    ...createRelationsSlice(set, get, q),
    ...createFoldersSlice(set, get, q),
    ...createSettingsSlice(set, get, q),
    ...createSaveSlice(set, get, q),
  };
});
