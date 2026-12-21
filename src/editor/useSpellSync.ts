import { useEffect } from "react";
import { useApp } from "../store";
import { spell } from "./spellClient";

/** Tells the spellchecker the project's language and the words it should accept: entity names and the project dictionary. */
export function useSpellSync() {
  // A string (not the entity list) so it doesn't recompute every time an entity field is edited
  const names = useApp((s) => s.entities.map((e) => e.name).join("\n"));
  const dictionary = useApp((s) => s.dictionary);
  const language = useApp((s) => s.bookFormat.language);
  useEffect(() => spell.setLanguage(language), [language]);
  useEffect(() => spell.setKnown(names.split("\n"), dictionary), [names, dictionary]);
}
