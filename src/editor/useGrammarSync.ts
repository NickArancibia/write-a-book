import { useEffect } from "react";
import { useApp } from "../store";
import { grammar } from "./grammarClient";

/** Tells the grammar check the project's language and which suggestions were ignored in it. */
export function useGrammarSync() {
  const ignored = useApp((s) => s.grammarIgnored);
  const language = useApp((s) => s.bookFormat.language);
  useEffect(() => grammar.setLanguage(language), [language]);
  useEffect(() => grammar.setIgnored(ignored), [ignored]);
}
