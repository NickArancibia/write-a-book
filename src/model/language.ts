/**
 * The language a project is written in (not the interface's): which dictionary the spellchecker uses, what the grammar
 * check is told, how words are hyphenated and what the exported book says ("Capítulo 1" / "Chapter 1").
 */
export const TextLanguage = {
  SpanishLatinAmerica: "es-AR",
  SpanishSpain: "es-ES",
  EnglishUS: "en-US",
  EnglishUK: "en-GB",
} as const;
export type TextLanguage = (typeof TextLanguage)[keyof typeof TextLanguage];

export const TEXT_LANGUAGES: TextLanguage[] = Object.values(TextLanguage);

/** Projects from before the language could be chosen */
export const DEFAULT_TEXT_LANGUAGE: TextLanguage = TextLanguage.SpanishLatinAmerica;

/** "es" or "en": also the languages the interface is in. */
export const baseLanguage = (language: TextLanguage): "es" | "en" => (language.startsWith("en") ? "en" : "es");

/** `lang` attribute for the text. Browsers have a single set of hyphenation rules for Spanish. */
export const htmlLang = (language: TextLanguage): string => (baseLanguage(language) === "es" ? "es" : language);

const SPAIN_TIME_ZONES = ["Europe/Madrid", "Atlantic/Canary", "Africa/Ceuta"];

/**
 * Language for a new project: the interface's, in the variety of where the computer is. For Spanish that's told by its
 * time zone: many computers in Latin America are set to "es-ES", and there the dictionary would mark "tenés" as wrong.
 */
export function languageForNewProject(interfaceLanguage: "es" | "en", system: string, timeZone: string): TextLanguage {
  if (interfaceLanguage === "es") return SPAIN_TIME_ZONES.includes(timeZone) ? TextLanguage.SpanishSpain : TextLanguage.SpanishLatinAmerica;
  return system.toLowerCase() === "en-gb" ? TextLanguage.EnglishUK : TextLanguage.EnglishUS;
}
