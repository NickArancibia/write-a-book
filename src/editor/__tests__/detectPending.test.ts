import { describe, expect, it } from "vitest";
import { findPendingMatches } from "../detectPending";

const texts = (s: string) => findPendingMatches(s).map((p) => p.text);

describe("findPendingMatches", () => {
  it("detects italics with a keyword (typical cases)", () => {
    expect(texts("los lobos del bosque. *Esto falta desarrollar mejor, de qué se alimentan*")).toEqual([
      "Esto falta desarrollar mejor, de qué se alimentan",
    ]);
    expect(texts("un valle (*pensar nombre del valle*) que se inunda")).toEqual(["pensar nombre del valle"]);
    expect(texts("se esconden en algún pueblo *ver* y esperan")).toEqual(["ver"]);
    expect(texts("la batalla del puerto en *missing*.")).toEqual(["missing"]);
    expect(texts("una mujer llamada *Pensar* que sería")).toEqual(["Pensar"]);
  });

  it("ignores italics that are just emphasis", () => {
    expect(texts("los habitantes de la costa son conocidos como *marinos*.")).toEqual([]);
    expect(texts("**negrita con ver adentro**")).toEqual([]);
    expect(texts("2 * 3 * 4")).toEqual([]);
  });

  it("detects parentheses with a keyword and explicit markers", () => {
    expect(texts("contra su socio (acá ver si conviene que Ilse traicione a Aldo).")).toEqual([
      "acá ver si conviene que Ilse traicione a Aldo",
    ]);
    expect(texts("(Guardia y vigilancia)")).toEqual([]);
    expect(texts("Capítulo 3\nTODO: escena del juicio\nsigue")).toEqual(["TODO: escena del juicio"]);
  });

  it("gives positions and context within the same paragraph", () => {
    const s = "Primera línea.\nLa nación de *pensar nombre* queda al norte.";
    const [p] = findPendingMatches(s);
    expect(s.slice(p.start, p.end)).toBe("*pensar nombre*");
    expect(p.before).toBe("La nación de ");
    expect(p.after).toBe(" queda al norte.");
  });
});
