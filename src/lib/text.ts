/** Lowercase without accents, to compare or search text ("Árbol" and "arbol" match). */
export const fold = (s: string, locale?: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale);
