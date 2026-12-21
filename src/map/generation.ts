import type { Region } from "../model/types";
import { assignColors, generateLandmass, neighbors, placeLandmass, splitNatural, type Pt } from "./geometry";
import { MAP_COLOR_VALUES } from "./palette";
import type { Dividing, Generating, Rough, Size } from "./types";

const COAST: Record<Rough, number> = { low: 0.25, mid: 0.55, high: 0.9 };
const SIZE: Record<Size, number> = { large: 0.38, medium: 0.2, small: 0.11 };
const BORDERS: Record<Rough, number> = { low: 0, mid: 0.5, high: 0.9 };

function colorCells(cells: Pt[][], seed: number) {
  const shapes = cells.map((points, i) => ({ id: String(i), points }));
  const colors = assignColors(shapes.map((x) => x.id), neighbors(shapes, 0.01), MAP_COLOR_VALUES, seed % MAP_COLOR_VALUES.length);
  return shapes.map((x) => colors.get(x.id)!);
}

export const newSeed = () => 1 + Math.floor(Math.random() * 1e6);

/** Cells (and their colors) of splitting an area as the "Dividir" (Split) form says */
export function dividePreviewOf(points: Pt[], dividing: Dividing) {
  const cells = splitNatural(points, dividing.n, dividing.seed, { roughness: BORDERS[dividing.borders], even: dividing.even });
  return { cells, colors: colorCells(cells, dividing.seed) };
}

/** Outline, cells and colors of a generated landmass; `width` may exceed the map's (the canvas grows) */
export function generatePreviewOf(map: { width: number; height: number }, areas: Region[], generating: Generating) {
  // Size relative to the canvas; if land is already drawn, it goes in the largest free space
  const f = SIZE[generating.size];
  const rx = map.width * f;
  const ry = map.height * f;
  const { center: [cx, cy], width } = placeLandmass(map.width, map.height, areas.map((r) => r.points), rx, ry);
  const outline = generateLandmass(width, map.height, generating.seed, COAST[generating.coast], { cx, cy, rx, ry });
  const cells = generating.parts > 1
    ? splitNatural(outline, generating.parts, generating.seed, { roughness: BORDERS[generating.borders], even: generating.even })
    : [];
  return { outline, cells, colors: colorCells(cells, generating.seed), width };
}
