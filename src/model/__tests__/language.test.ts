import { describe, expect, it } from "vitest";
import { TEXT_LANGUAGES, TextLanguage, baseLanguage, htmlLang, languageForNewProject } from "../language";

describe("language of the text", () => {
  it("a new project follows the interface, in the variety of where the computer is", () => {
    expect(languageForNewProject("es", "es-ES", "Europe/Madrid")).toBe(TextLanguage.SpanishSpain);
    expect(languageForNewProject("es", "es-ES", "America/Argentina/Buenos_Aires")).toBe(TextLanguage.SpanishLatinAmerica);
    expect(languageForNewProject("es", "es-MX", "America/Mexico_City")).toBe(TextLanguage.SpanishLatinAmerica);
    expect(languageForNewProject("en", "en-GB", "Europe/London")).toBe(TextLanguage.EnglishUK);
    expect(languageForNewProject("en", "es-ES", "Europe/Madrid")).toBe(TextLanguage.EnglishUS);
  });

  it("base language and `lang` attribute", () => {
    expect(TEXT_LANGUAGES.map(baseLanguage)).toEqual(["es", "es", "en", "en"]);
    expect(TEXT_LANGUAGES.map(htmlLang)).toEqual(["es", "es", "en-US", "en-GB"]);
  });
});
