import type { CSSProperties } from "react";
import { DEFAULT_TEXT_LANGUAGE, TEXT_LANGUAGES, type TextLanguage } from "../model/language";
import { fontById } from "./fonts";

/** Base format for the whole manuscript (like Word "styles"). Manual formatting in a text overrides it. */
export interface BookFormat {
  font: string;
  /** px */
  size: number;
  lineHeight: number;
  /** first-line indent, in em (0 = no indent) */
  indent: number;
  /** space between paragraphs, in em */
  spacing: number;
  justify: boolean;
  /** Page size for the page view (and the page count) */
  page: PageSize;
  /** Language of the text (of the whole project: notes and entries too) */
  language: TextLanguage;
}

export const PageSize = {
  Pocket: "pocket",
  Novel: "novel",
  A5: "a5",
  A4: "a4",
} as const;
export type PageSize = (typeof PageSize)[keyof typeof PageSize];

/** Page sizes in cm: width, height and margins (top, outer, bottom, inner). */
export const PAGE_SIZES: Record<PageSize, { width: number; height: number; margin: [number, number, number, number] }> = {
  [PageSize.Pocket]: { width: 11, height: 17.5, margin: [1.6, 1.4, 1.8, 1.4] },
  [PageSize.Novel]: { width: 15, height: 23, margin: [2, 1.8, 2.2, 1.8] },
  [PageSize.A5]: { width: 14.8, height: 21, margin: [2, 1.8, 2.2, 1.8] },
  [PageSize.A4]: { width: 21, height: 29.7, margin: [2.5, 2.5, 2.5, 2.5] },
};
export const PAGE_SIZE_ORDER: PageSize[] = [PageSize.Pocket, PageSize.Novel, PageSize.A5, PageSize.A4];

export const DEFAULT_BOOK_FORMAT: BookFormat = {
  font: "newsreader", size: 18, lineHeight: 1.7, indent: 1.5, spacing: 0, justify: false, page: PageSize.Novel,
  language: DEFAULT_TEXT_LANGUAGE,
};

/** Page in screen pixels; the margins are the area without text. */
export interface PageGeometry {
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
  /** Gap between one page and the next */
  gap: number;
}

/**
 * Pages are drawn to scale: the book's default font size (18 px) equals 11 pt in print,
 * the typical body size of a novel. That way lines per page and pages per chapter resemble those of
 * a real book, and the text looks the chosen size.
 */
const PX_PER_CM = (96 / 2.54) * (18 / ((11 * 96) / 72));
const PAGE_GAP = 28;

export function pageGeometry(id: PageSize): PageGeometry {
  const p = PAGE_SIZES[id] ?? PAGE_SIZES[PageSize.Novel];
  const px = (cm: number) => Math.round(cm * PX_PER_CM);
  const [top, right, bottom, left] = p.margin.map(px);
  return { width: px(p.width), height: px(p.height), top, right, bottom, left, gap: PAGE_GAP };
}

/** CSS variables for the pages */
export function pageStyle(g: PageGeometry): CSSProperties {
  return {
    ["--page-w" as string]: `${g.width}px`,
    ["--page-h" as string]: `${g.height}px`,
    ["--page-mt" as string]: `${g.top}px`,
    ["--page-mr" as string]: `${g.right}px`,
    ["--page-mb" as string]: `${g.bottom}px`,
    ["--page-ml" as string]: `${g.left}px`,
    ["--page-gap" as string]: `${g.gap}px`,
  };
}

export function parseBookFormat(raw: string | null): BookFormat {
  if (!raw) return DEFAULT_BOOK_FORMAT;
  try {
    const f = { ...DEFAULT_BOOK_FORMAT, ...JSON.parse(raw) } as BookFormat;
    return {
      ...f,
      page: PAGE_SIZES[f.page] ? f.page : DEFAULT_BOOK_FORMAT.page,
      language: TEXT_LANGUAGES.includes(f.language) ? f.language : DEFAULT_BOOK_FORMAT.language,
    };
  } catch { return DEFAULT_BOOK_FORMAT; }
}

/** CSS variables used by the manuscript editor. */
export function bookFormatStyle(f: BookFormat): CSSProperties {
  return {
    ["--book-font" as string]: fontById(f.font).css,
    ["--book-size" as string]: `${f.size}px`,
    ["--book-leading" as string]: String(f.lineHeight),
    ["--book-indent" as string]: `${f.indent}em`,
    ["--book-spacing" as string]: `${f.spacing}em`,
    ["--book-align" as string]: f.justify ? "justify" : "left",
  };
}
