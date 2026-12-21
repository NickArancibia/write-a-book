/** Fonts available for writing (all bundled with the app: they work without internet). */
export interface WritingFont {
  id: string;
  label: string;
  /** CSS font-family value */
  css: string;
  /** Family name of the static font (Word documents, PDF) */
  family: string;
  /** @fontsource package with the static files (embedded in PDFs) */
  files: string;
}

export const WRITING_FONTS: WritingFont[] = [
  { id: "newsreader", label: "Newsreader", css: '"Newsreader Variable", Georgia, serif', family: "Newsreader", files: "newsreader" },
  { id: "literata", label: "Literata", css: '"Literata Variable", Georgia, serif', family: "Literata", files: "literata" },
  { id: "garamond", label: "EB Garamond", css: '"EB Garamond Variable", Garamond, serif', family: "EB Garamond", files: "eb-garamond" },
  { id: "lora", label: "Lora", css: '"Lora Variable", Georgia, serif', family: "Lora", files: "lora" },
  { id: "sourceserif", label: "Source Serif", css: '"Source Serif 4 Variable", Georgia, serif', family: "Source Serif 4", files: "source-serif-4" },
  { id: "inter", label: "Inter", css: '"Inter Variable", system-ui, sans-serif', family: "Inter", files: "inter" },
  { id: "cinzel", label: "Cinzel", css: '"Cinzel Variable", serif', family: "Cinzel", files: "cinzel" },
  { id: "courier", label: "Courier Prime", css: '"Courier Prime", "Courier New", monospace', family: "Courier Prime", files: "courier-prime" },
];

export const fontById = (id: string | undefined) => WRITING_FONTS.find((f) => f.id === id) ?? WRITING_FONTS[0];

/** The writing font a CSS font-family value refers to (fonts chosen by hand are stored as their CSS value). */
export const fontByCss = (css: string | undefined) => WRITING_FONTS.find((f) => f.css === css);
