import type { JSONContent } from "@tiptap/core";
import { fontByCss, fontById, type WritingFont } from "../editor/fonts";
import type { ExportBook } from "./book";

/**
 * Static font files (regular, italic, bold, bold italic, Latin) of the writing fonts. They're embedded in
 * PDFs and Word documents; loaded only when exporting.
 */
const FONT_FILES = import.meta.glob(
  "../../node_modules/@fontsource/{newsreader,literata,eb-garamond,lora,source-serif-4,inter,cinzel,courier-prime}/files/*-latin-{400,700}-{normal,italic}.woff",
  { query: "?url", import: "default" },
) as Record<string, () => Promise<string>>;

export type FaceStyle = { bold: boolean; italic: boolean };

/** URL of a face's file, or null if the family doesn't have it (Cinzel has no italics). */
export async function fontFileUrl(font: WritingFont, { bold, italic }: FaceStyle): Promise<string | null> {
  const name = `${font.files}-latin-${bold ? 700 : 400}-${italic ? "italic" : "normal"}.woff`;
  const path = Object.keys(FONT_FILES).find((p) => p.endsWith(`/${font.files}/files/${name}`));
  return path ? FONT_FILES[path]() : null;
}

/** The face's WOFF bytes, falling back to the upright and then the regular face. */
export async function fontFileBytes(font: WritingFont, style: FaceStyle): Promise<ArrayBuffer> {
  for (const s of [style, { ...style, italic: false }, { bold: false, italic: false }]) {
    const url = await fontFileUrl(font, s);
    if (url) return (await fetch(url)).arrayBuffer();
  }
  throw new Error(`Missing font files for ${font.family}`);
}

/** Writing fonts a book uses: its own, any chosen by hand in the text and, optionally, the titles' (Cinzel). */
export function fontsUsed(book: ExportBook, withDisplay: boolean): WritingFont[] {
  const out = new Set<WritingFont>([fontById(book.format.font)]);
  if (withDisplay) out.add(fontById("cinzel"));
  const walk = (n: JSONContent) => {
    for (const m of n.marks ?? []) {
      if (m.type === "textStyle" && m.attrs?.fontFamily) {
        const f = fontByCss(String(m.attrs.fontFamily));
        if (f) out.add(f);
      }
    }
    n.content?.forEach(walk);
  };
  for (const ch of book.chapters) if (ch.doc) walk(ch.doc);
  return [...out];
}

/**
 * WOFF 1.0 → plain TrueType/OpenType (what Word can embed). A WOFF is the same tables, each one
 * zlib-compressed when that made it smaller, behind a different header.
 */
export async function woffToSfnt(woff: ArrayBuffer): Promise<Uint8Array> {
  const src = new DataView(woff);
  if (src.getUint32(0) !== 0x774f4646) throw new Error("Not a WOFF file"); // "wOFF"
  const flavor = src.getUint32(4);
  const numTables = src.getUint16(12);
  const tables: { tag: number; checksum: number; data: Uint8Array }[] = [];
  for (let i = 0; i < numTables; i++) {
    const e = 44 + i * 20;
    const offset = src.getUint32(e + 4), compLength = src.getUint32(e + 8), origLength = src.getUint32(e + 12);
    const raw = new Uint8Array(woff, offset, compLength);
    const data = compLength < origLength ? await inflate(raw) : raw.slice();
    tables.push({ tag: src.getUint32(e), checksum: src.getUint32(e + 16), data: data.subarray(0, origLength) });
  }
  const pad = (n: number) => (n + 3) & ~3;
  const headerSize = 12 + numTables * 16;
  const size = tables.reduce((s, t) => s + pad(t.data.length), headerSize);
  const out = new Uint8Array(size);
  const dst = new DataView(out.buffer);
  let pow = 1, log = 0;
  while (pow * 2 <= numTables) { pow *= 2; log++; }
  dst.setUint32(0, flavor);
  dst.setUint16(4, numTables);
  dst.setUint16(6, pow * 16);
  dst.setUint16(8, log);
  dst.setUint16(10, numTables * 16 - pow * 16);
  let offset = headerSize;
  tables.forEach((t, i) => {
    const r = 12 + i * 16;
    dst.setUint32(r, t.tag);
    dst.setUint32(r + 4, t.checksum);
    dst.setUint32(r + 8, offset);
    dst.setUint32(r + 12, t.data.length);
    out.set(t.data, offset);
    offset += pad(t.data.length);
  });
  return out;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
