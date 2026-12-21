/** Shapes a place can take on the map (free texts are separate). */
export type PlaceShape = "point" | "line" | "area";

/** Kind chosen in the palette to place on the map */
export interface ActiveKind {
  label: string; icon: string; shape: PlaceShape; color: string;
  /** Place an existing place (without creating a new one) */
  existingId?: string;
}

/** Roughness of coasts and borders */
export type Rough = "low" | "mid" | "high";
/** Size of a generated landmass relative to the canvas */
export type Size = "large" | "medium" | "small";

/** "Dividir" (Split) form for the selected area */
export interface Dividing { n: number; prefix: string; seed: number; borders: Rough; even: boolean }

/** "Generar territorio" (Generate territory) form */
export interface Generating {
  name: string; parts: number; prefix: string; seed: number; coast: Rough; borders: Rough; even: boolean; size: Size;
}
