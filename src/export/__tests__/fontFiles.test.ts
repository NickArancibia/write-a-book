import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import fontkit from "@pdf-lib/fontkit";
import { woffToSfnt } from "../fontFiles";

describe("woffToSfnt", () => {
  it("turns a WOFF into a TrueType font with the same glyphs and metrics", async () => {
    const woff = readFileSync("node_modules/@fontsource/lora/files/lora-latin-400-normal.woff");
    const ttf = await woffToSfnt(woff.buffer.slice(woff.byteOffset, woff.byteOffset + woff.byteLength));
    const a = fontkit.create(Buffer.from(woff)), b = fontkit.create(Buffer.from(ttf));
    expect(b.familyName).toBe(a.familyName);
    expect(b.numGlyphs).toBe(a.numGlyphs);
    const width = (f: typeof a) => f.layout("Ñandú —¿Qué?").advanceWidth;
    expect(width(b)).toBe(width(a));
    expect(new DataView(ttf.buffer).getUint32(0)).not.toBe(0x774f4646);
  });

  it("rejects files that aren't WOFF", async () => {
    await expect(woffToSfnt(new Uint8Array(64).buffer)).rejects.toThrow("Not a WOFF");
  });
});
