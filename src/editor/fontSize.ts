/** Sizes offered in the formatting bar (px); any other between the limits can be typed */
export const FONT_SIZES = [12, 14, 16, 18, 20, 22, 24, 28, 32, 40, 48, 60, 72];
/** Beyond this a line wouldn't fit well in the smallest page */
export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 120;

/** A size typed by hand ("19", "10,5", "10.5"), or null if it isn't one that can be used. */
export function parseFontSize(typed: string): number | null {
  const text = typed.trim().replace(",", ".");
  if (!/^\d+(\.\d*)?$/.test(text)) return null;
  const size = Math.round(Number(text) * 10) / 10;
  return size >= MIN_FONT_SIZE && size <= MAX_FONT_SIZE ? size : null;
}

/** Sizes for the list: the usual ones plus the one the text has, if it's another. */
export function listedSizes(current: number | null): number[] {
  return current === null || FONT_SIZES.includes(current) ? FONT_SIZES : [...FONT_SIZES, current].sort((a, b) => a - b);
}
