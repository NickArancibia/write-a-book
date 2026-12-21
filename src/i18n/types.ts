/** Shapes shared by both dictionaries. */
export type Lang = "es" | "en";

export interface FieldText { label: string; placeholder?: string }

export interface TypeText {
  label: string;
  plural: string;
  /** "Nuevo personaje", "Nueva facción"… (respects Spanish grammatical gender) */
  create: string;
  namePlaceholder: string;
  addInside: string;
}
