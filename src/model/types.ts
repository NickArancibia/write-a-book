import type { EntityFields, EntityType } from "./entities";
import { TextFormat, type ChapterType, type DocKind, type DocStatus } from "./documents";
import type { RelationKind } from "./relations";

/** An entry (character, place, event…). */
export interface Entity {
  id: string;
  type: EntityType;
  name: string;
  parentId: string | null;
  fields: EntityFields;
  notes: string;
  notesFormat: TextFormat;
  /** Manual order among siblings (same type and same parent) */
  sort: number;
  /** Sidebar folder (only applies to top-level entities) */
  folderId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocMeta {
  id: string;
  kind: DocKind;
  parentId: string | null;
  title: string;
  format: TextFormat;
  /** Writing status (chapters) */
  status: DocStatus;
  /** Short summary */
  synopsis: string;
  /** Chapters: a chapter or a free page */
  chapterType: ChapterType;
  /** Chapters: whether its pages show their number (a "Part I" page usually doesn't) */
  pageNumbers: boolean;
  sort: number;
  /** Sidebar folder (notes) */
  folderId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Relation {
  id: string;
  fromId: string;
  toId: string;
  kind: RelationKind;
  /** Free text: the reason of an `other` relation */
  note: string;
}

/** Folder scope: "note", "map" or "entity:<type>" (folders don't mix across groups). */
export type FolderScope = "note" | "map" | `entity:${EntityType}`;
export const FolderScope = {
  Note: "note",
  Map: "map",
  entity: (type: EntityType) => `entity:${type}` as const,
} as const;

export interface Folder {
  id: string;
  scope: FolderScope;
  name: string;
  sort: number;
}

export interface MapMeta {
  id: string;
  name: string;
  /** Place the map represents (optional) */
  placeId: string | null;
  /** Background image as a data URL ("" = no image) */
  background: string;
  width: number;
  height: number;
  sort: number;
  /** Sidebar folder */
  folderId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** area = polygon · point = a single point (city…) · line = a path (river, road) · text = free text (no place) */
export const RegionShape = {
  Area: "area",
  Point: "point",
  Line: "line",
  Text: "text",
} as const;
export type RegionShape = (typeof RegionShape)[keyof typeof RegionShape];

export interface Region {
  id: string;
  mapId: string;
  /** Place entity this region represents ("" for free texts) */
  entityId: string;
  points: [number, number][];
  color: string;
  shape: RegionShape;
  /** Free text only: the text and how it looks */
  text?: string;
  props?: TextProps;
  /** Areas: where the name goes, if moved by hand (otherwise it's computed) */
  labelAt?: [number, number];
}

/** Size of a new map, in map units. */
export const DEFAULT_MAP_SIZE = { width: 1600, height: 1000 };

/** Appearance of a free text on the map. size in map units; angle in degrees. */
export interface TextProps {
  size: number;
  angle: number;
  font: "classic" | "italic" | "plain";
}

export const DEFAULT_TEXT_PROPS: TextProps = { size: 32, angle: 0, font: "classic" };
