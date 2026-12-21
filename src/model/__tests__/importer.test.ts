import { describe, expect, it } from "vitest";
import { buildImportPlan, classify, cleanMarkdown, parsePeopleList } from "../importer";
import { EntityType } from "../entities";
import { DocKind } from "../documents";

describe("classify", () => {
  it("uses the closest folder", () => {
    expect(classify({ name: "Aldo Merin", folder: "Novela del faro/Personajes" })).toBe(EntityType.Character);
    expect(classify({ name: "Trasfondo", folder: "Novela del faro/Historia general" })).toBe(DocKind.Note);
    expect(classify({ name: "Valmora", folder: "Mundo/Lugares" })).toBe(EntityType.Place);
    expect(classify({ name: "Los Cuervos", folder: "Facciones" })).toBe(EntityType.Faction);
  });

  it("detects groups inside Personajes", () => {
    expect(classify({ name: "Hermanos Dalgar", folder: "Novela/Personajes" })).toBe(EntityType.Group);
    expect(classify({ name: "Familia Brenner", folder: "Personajes" })).toBe(EntityType.Group);
    expect(classify({ name: "Odo Dalgar (Padre)", folder: "Personajes" })).toBe(EntityType.Character);
  });

  it("doesn't mistake the novel's title for a category", () => {
    expect(classify({ name: "Trasfondo", folder: "La ciudad sin sol/Historia" })).toBe(DocKind.Note);
    expect(classify({ name: "Personajes", folder: "La ciudad sin sol" })).toBe(DocKind.Note);
    expect(classify({ name: "Mara", folder: "La ciudad sin sol/Personajes" })).toBe(EntityType.Character);
    expect(classify({ name: "Norte", folder: "01 - Lugares" })).toBe(EntityType.Place);
  });

  it("without a recognizable folder it's a note", () => {
    expect(classify({ name: "Personajes", folder: "Novela corte" })).toBe(DocKind.Note);
    expect(classify({ name: "Ideas", folder: "" })).toBe(DocKind.Note);
  });
});

describe("cleanMarkdown", () => {
  it("normalizes bullets, removes empty ones and wikilinks", () => {
    const src = "+ Guardia del puerto\r\n+ Buena con los mapas\n+ \n\n\n\n\t+ Hijo - [[Lio Fenn|Lio]]\n- [[Valmora]]";
    expect(cleanMarkdown(src)).toBe("- Guardia del puerto\n- Buena con los mapas\n\n\t- Hijo - Lio\n- Valmora");
  });

  it("keeps italics and separators", () => {
    expect(cleanMarkdown("- - -\n*Esto falta desarrollar mejor*")).toBe("- - -\n*Esto falta desarrollar mejor*");
  });
});

describe("parsePeopleList", () => {
  it("extracts Role - Name, ignoring roles without a name", () => {
    const src = [
      "- Regente - Corvin III Fenn",
      "\t- Hijo mayor - Lio Fenn",
      "- Tesorera (Finanzas) - Pía Orsel",
      "- Juez mayor (Tribunales) -",
      "- Capitán (Guardia)",
      "- Cartógrafo - Tomás Vey",
    ].join("\n");
    expect(parsePeopleList(src)).toEqual([
      { role: "Regente", name: "Corvin III Fenn" },
      { role: "Hijo mayor", name: "Lio Fenn" },
      { role: "Tesorera (Finanzas)", name: "Pía Orsel" },
      { role: "Cartógrafo", name: "Tomás Vey" },
    ]);
  });
});

describe("buildImportPlan", () => {
  const files = [
    { relPath: "Novela corte/Personajes.md", name: "Personajes", folder: "Novela corte", content: "+ Regente - Corvin III Fenn\n+ Mensajero - " },
    { relPath: "N/Personajes/Ilse Varo.md", name: "Ilse Varo", folder: "N/Personajes", content: "+ Espía\n+ " },
    { relPath: "N/Personajes/Aldo Merin.md", name: "Aldo Merin", folder: "N/Personajes", content: "+ Capitán" },
    { relPath: "N/Vacía.md", name: "Vacía", folder: "N", content: "  \n" },
  ];

  it("flags character lists, duplicates and empty notes", () => {
    const plan = buildImportPlan(files, new Set(["character:aldo merin"]));
    expect(plan.map((p) => [p.name, p.kind, p.include])).toEqual([
      ["Personajes", DocKind.Note, true],
      ["Ilse Varo", EntityType.Character, true],
      ["Aldo Merin", EntityType.Character, false],
      ["Vacía", DocKind.Note, false],
    ]);
    expect(plan[0].listedPeople).toEqual([{ role: "Regente", name: "Corvin III Fenn" }]);
    expect(plan[0].splitList).toBe(true);
    expect(plan[1].content).toBe("- Espía");
  });
});
