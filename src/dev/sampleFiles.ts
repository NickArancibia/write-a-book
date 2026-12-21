import type { MarkdownFile } from "../model/importer";

/** Sample files to preview the import dialog (`#preview&view=import`). */
export const SAMPLE_FILES: MarkdownFile[] = [
  { relPath: "La ciudad sin sol/Personajes/Mara Ilven.md", name: "Mara Ilven", folder: "La ciudad sin sol/Personajes", content: "+ Capitana de la guardia" },
  { relPath: "La ciudad sin sol/Personajes/Hermanos Arrandel.md", name: "Hermanos Arrandel", folder: "La ciudad sin sol/Personajes", content: "+ Teo y Lia" },
  { relPath: "La ciudad sin sol/Personajes/Oren Vass.md", name: "Oren Vass", folder: "La ciudad sin sol/Personajes", content: "+ Médico del anillo bajo\n+ " },
  { relPath: "La ciudad sin sol/Historia/Trasfondo.md", name: "Trasfondo", folder: "La ciudad sin sol/Historia", content: "El Faro *pensar quién lo mantiene*." },
  { relPath: "La ciudad sin sol/Reparto.md", name: "Personajes", folder: "La ciudad sin sol", content: "+ Regente - Aldric Vane\n+ Consejera - Ysolde Marr\n+ Verdugo - " },
];
