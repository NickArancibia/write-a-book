import { create } from "zustand";
import { StorageKey, readSetting, writeSetting } from "../lib/settings";
import { en } from "./en";
import { es, type Dict } from "./es";
import type { Lang } from "./types";

export type { Dict } from "./es";
export type { Lang } from "./types";

const DICTS: Record<Lang, Dict> = { es, en };

function initialLang(): Lang {
  const saved = readSetting(StorageKey.Lang);
  if (saved === "es" || saved === "en") return saved;
  const system = typeof navigator === "undefined" ? "es" : navigator.language;
  return system.toLowerCase().startsWith("es") ? "es" : "en";
}

interface LangState {
  lang: Lang;
  setLang: (l: Lang) => void;
}

export const useLang = create<LangState>((set) => ({
  lang: initialLang(),
  setLang(lang) {
    writeSetting(StorageKey.Lang, lang);
    setDocumentLang(lang);
    set({ lang });
  },
}));

/** `lang` of the page (hyphenation, spellcheck hints); no-op outside a browser (tests). */
function setDocumentLang(lang: Lang) {
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

setDocumentLang(useLang.getState().lang);

/** Texts in a given language: for what goes in the book, which may not be in the interface's. */
export const dictFor = (lang: Lang): Dict => DICTS[lang];

/** Interface texts in the current language, outside React (the store, plain functions). */
export function currentDict(): Dict {
  return DICTS[useLang.getState().lang];
}

/** Interface texts in the current language. */
export function useT(): Dict {
  return DICTS[useLang((s) => s.lang)];
}

/** Locale for sorting/comparing text in the current language. */
export function useLocale(): string {
  return useLang((s) => s.lang);
}
