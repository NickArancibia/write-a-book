/** A color as 0–255 channels plus alpha (0–1). */
export interface Rgba { r: number; g: number; b: number; a: number }

/** Reads "#rgb", "#rrggbb", "#rrggbbaa", "rgb(…)" or "rgba(…)"; null for anything else. */
export function parseColor(value: string | null | undefined): Rgba | null {
  const v = (value ?? "").trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) {
    const [r, g, b] = m[1].split("").map((c) => parseInt(c + c, 16));
    return { r, g, b, a: 1 };
  }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
  if (m) {
    const n = parseInt(m[1], 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
  }
  m = /^rgba?\(([^)]+)\)$/.exec(v);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map((p) => (p.endsWith("%") ? (parseFloat(p) / 100) * 255 : parseFloat(p)));
    if (parts.length < 3 || parts.slice(0, 3).some((x) => !Number.isFinite(x))) return null;
    const a = parts[3] === undefined ? 1 : parts[3] > 1 ? parts[3] / 255 : parts[3];
    return { r: parts[0], g: parts[1], b: parts[2], a };
  }
  return null;
}

/** The color as it looks over a white page (alpha blended away). */
export function onWhite(c: Rgba): Rgba {
  const mix = (x: number) => Math.round(x * c.a + 255 * (1 - c.a));
  return { r: mix(c.r), g: mix(c.g), b: mix(c.b), a: 1 };
}

/** "RRGGBB" (no #), as Word documents want it. */
export const hex6 = (c: Rgba) => [c.r, c.g, c.b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase();
