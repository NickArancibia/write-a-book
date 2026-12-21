import { useLightMode } from "../hooks/useLightMode";

export type ThemeName = "forest";
type Mode = "dark" | "light";

/**
 * Applies the theme and the mode (light or dark, see `useLightMode`) on <html>, and keeps the mode up to date.
 * index.html does the same before the app loads, so it doesn't flash. The theme infrastructure is ready in case
 * variants are added later.
 */
export function applyTheme(theme: ThemeName = "forest") {
  const root = document.documentElement;
  root.dataset.theme = theme;
  const applyMode = (light: boolean) => { root.dataset.mode = (light ? "light" : "dark") satisfies Mode; };
  applyMode(useLightMode.getState().on);
  useLightMode.subscribe(({ on }) => applyMode(on));
}
