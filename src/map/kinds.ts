import {
  Anchor, Beer, Bird, BookOpen, Bridge, Building, Castle, Cherry, Church, Columns3, Crown, Droplets, Eye, Factory, Fence,
  Fish, Flag, Flame, Flower2, Gem, Ghost, Hammer, Hourglass, House, Key, Landmark, Leaf, MapPin, Moon, Mountain,
  MountainSnow, PawPrint, Pickaxe, Route, Scroll, Shield, Ship, Skull, Snowflake, Sparkles, Sprout, Star, Store, Sun,
  Swords, Tent, TowerControl, TreePine, Trees, Warehouse, WavesHorizontal, Wheat, type LucideIcon,
} from "lucide-react";
import type { Entity, RegionShape } from "../model/types";
import { es } from "../i18n/es";
import { en } from "../i18n/en";
import { ENTITY_TYPES, EntityType } from "../model/entities";
import { fold } from "../lib/text";

/** Icons available for places (the key is what gets stored in the entry: fields.icono). */
export const PLACE_ICONS: Record<string, LucideIcon> = {
  pin: MapPin, crown: Crown, building: Building, house: House, shield: Shield, castle: Castle, anchor: Anchor,
  landmark: Landmark, church: Church, tower: TowerControl, ruins: Columns3, pickaxe: Pickaxe, beer: Beer, tent: Tent,
  swords: Swords, mountain: Mountain, snow: MountainSnow, flame: Flame, trees: Trees, pine: TreePine,
  water: WavesHorizontal, droplets: Droplets, route: Route, bridge: Bridge, flower: Flower2, sprout: Sprout, leaf: Leaf,
  cherry: Cherry, wheat: Wheat, fence: Fence, gem: Gem, hammer: Hammer, store: Store, warehouse: Warehouse,
  factory: Factory, ship: Ship, fish: Fish, bird: Bird, paw: PawPrint, skull: Skull, ghost: Ghost, sparkles: Sparkles,
  eye: Eye, book: BookOpen, scroll: Scroll, key: Key, hourglass: Hourglass, star: Star, flag: Flag, sun: Sun,
  moon: Moon, snowflake: Snowflake,
};

/** Natural-area textures (forests, lakes): they are not territories, they are drawn on top. */
export type Texture = "forest" | "water";

export type PlaceKindId = "capital" | "city" | "village" | "fortress" | "castle" | "port" | "temple" | "tower" | "ruins" | "mine" | "inn" | "camp" | "battlefield" | "bridge" | "mountain" | "volcano" | "forest" | "lake" | "spring" | "river" | "road";

export interface PlaceKind {
  /** Its name in each language is in the dictionaries (`t.map.placeKinds`) */
  id: PlaceKindId;
  icon: string;
  shape: Exclude<RegionShape, "text">;
  group: "built" | "natural" | "line";
  /** Line color (rivers, roads) */
  color?: string;
  /** Natural areas: texture they are filled with */
  texture?: Texture;
}

/** Predefined kinds to place on the map. The user can also create their own. */
export const MAP_KINDS: PlaceKind[] = [
  { id: "capital", icon: "crown", shape: "point", group: "built" },
  { id: "city", icon: "building", shape: "point", group: "built" },
  { id: "village", icon: "house", shape: "point", group: "built" },
  { id: "fortress", icon: "shield", shape: "point", group: "built" },
  { id: "castle", icon: "castle", shape: "point", group: "built" },
  { id: "port", icon: "anchor", shape: "point", group: "built" },
  { id: "temple", icon: "landmark", shape: "point", group: "built" },
  { id: "tower", icon: "tower", shape: "point", group: "built" },
  { id: "ruins", icon: "ruins", shape: "point", group: "built" },
  { id: "mine", icon: "pickaxe", shape: "point", group: "built" },
  { id: "inn", icon: "beer", shape: "point", group: "built" },
  { id: "camp", icon: "tent", shape: "point", group: "built" },
  { id: "battlefield", icon: "swords", shape: "point", group: "built" },
  { id: "bridge", icon: "bridge", shape: "point", group: "built" },
  { id: "mountain", icon: "mountain", shape: "point", group: "natural" },
  { id: "volcano", icon: "flame", shape: "point", group: "natural" },
  { id: "forest", icon: "trees", shape: "area", group: "natural", texture: "forest" },
  { id: "lake", icon: "water", shape: "area", group: "natural", texture: "water" },
  { id: "spring", icon: "droplets", shape: "point", group: "natural" },
  { id: "river", icon: "water", shape: "line", group: "line", color: "#6f9fc0" },
  { id: "road", icon: "route", shape: "line", group: "line", color: "#b8a27a" },
];

const norm = (s: string) => fold(s.trim());

/** Names of the predefined kinds in every language: the "Tipo" (Kind) text may be in any of them. */
const KIND_LABELS = [es.map.placeKinds, en.map.placeKinds];

/** Predefined kind matching a "Tipo" (Kind) text (in any language). */
export function kindFromLabel(label: string | undefined): PlaceKind | undefined {
  if (!label) return undefined;
  const n = norm(label);
  return MAP_KINDS.find((k) => KIND_LABELS.some((labels) => norm(labels[k.id]) === n));
}

/** A place's icon: the chosen one, or its kind's, or the generic pin. */
export function placeIconKey(e: Pick<Entity, "fields">): string {
  const chosen = e.fields.icon;
  if (chosen && PLACE_ICONS[chosen]) return chosen;
  return kindFromLabel(e.fields.kind)?.icon ?? "pin";
}

export const placeIcon = (e: Pick<Entity, "fields">): LucideIcon => PLACE_ICONS[placeIconKey(e)] ?? MapPin;

/** A place's texture (if it is a natural area such as a forest or a lake). */
export const textureOf = (e: Pick<Entity, "fields"> | undefined): Texture | undefined => kindFromLabel(e?.fields.kind)?.texture;

/** Icon of any entry: places show their own (chosen or by kind), the rest the icon of their type. */
export const entityIcon = (e: Pick<Entity, "type" | "fields">): LucideIcon =>
  e.type === EntityType.Place ? placeIcon(e) : ENTITY_TYPES[e.type].icon;
