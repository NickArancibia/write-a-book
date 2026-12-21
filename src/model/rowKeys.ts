import { DocKind } from "./documents";
import { FolderScope, type DocMeta, type Entity, type MapMeta } from "./types";

/**
 * Sidebar rows are identified by a key "<kind>:<id>" ("entity:…", "doc:…", "map:…", "folder:…"):
 * one id space for drag and drop, multi-selection and folders.
 */
export type RowKind = "entity" | "doc" | "map" | "folder";
export type RowKey = string;

export const rowKey = (kind: RowKind, id: string): RowKey => `${kind}:${id}`;

export function parseRowKey(key: RowKey): { kind: RowKind; id: string } {
  const i = key.indexOf(":");
  return { kind: key.slice(0, i) as RowKind, id: key.slice(i + 1) };
}

/** Folder group of a row ("note", "map", "entity:<type>"), or null if the row can't go in a folder. */
export function folderScopeOf(key: RowKey, data: { entities: Entity[]; docs: DocMeta[]; maps: MapMeta[] }): FolderScope | null {
  const { kind, id } = parseRowKey(key);
  if (kind === "entity") { const e = data.entities.find((x) => x.id === id); return e ? FolderScope.entity(e.type) : null; }
  if (kind === "doc") return data.docs.find((x) => x.id === id)?.kind === DocKind.Note ? FolderScope.Note : null;
  if (kind === "map") return data.maps.some((x) => x.id === id) ? FolderScope.Map : null;
  return null;
}

/** Entry type of an "entity:<type>" folder scope (null for notes and maps). */
export const entityTypeOfScope = (scope: FolderScope) => (scope.startsWith("entity:") ? scope.slice("entity:".length) : null);
