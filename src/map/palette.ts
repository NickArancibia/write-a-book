/** Named colors of the map. The names are translated in the dictionaries (`t.map.colors`). */
export type ColorName =
  | "moss" | "ochre" | "clay" | "slate" | "plum" | "teal" | "sand" | "rosewood"
  | "brass" | "blue" | "rust" | "green" | "stone";

export interface NamedColor { value: string; name: ColorName }

/** Region colors: muted, designed for the forest theme (shown with transparency). */
export const MAP_COLORS: NamedColor[] = [
  { value: "#7f9f6b", name: "moss" },
  { value: "#c09a4e", name: "ochre" },
  { value: "#b0705a", name: "clay" },
  { value: "#6f8fa3", name: "slate" },
  { value: "#8c7aa0", name: "plum" },
  { value: "#5f9488", name: "teal" },
  { value: "#a39470", name: "sand" },
  { value: "#9a6b6b", name: "rosewood" },
];

export const MAP_COLOR_VALUES = MAP_COLORS.map((c) => c.value);

/** Colors for free texts on the map (besides ink, which follows light/dark mode). */
export const TEXT_COLORS: NamedColor[] = [
  { value: "#d4a84f", name: "brass" }, { value: "#6f9fc0", name: "blue" },
  { value: "#9a6b6b", name: "rust" }, { value: "#7f9f6b", name: "green" },
  { value: "#a8a090", name: "stone" },
];

/** Line colors (rivers, roads, custom lines). */
export const LINE_COLORS = ["#6f9fc0", "#b8a27a", "#8a8f5a", "#9a6b6b", "#c09a4e", "#8c7aa0"];
