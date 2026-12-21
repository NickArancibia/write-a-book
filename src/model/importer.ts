import { EntityType } from "./entities";
import { DocKind } from "./documents";

/** What the Rust command `scan_markdown` returns. */
export interface MarkdownFile {
  relPath: string;
  name: string;
  folder: string;
  content: string;
}

export type ImportKind = EntityType | typeof DocKind.Note;

export interface ListedPerson {
  name: string;
  role: string;
}

export interface ImportItem {
  relPath: string;
  name: string;
  folder: string;
  /** Already cleaned content (Markdown) */
  content: string;
  kind: ImportKind;
  include: boolean;
  /** People detected in a "Role - Name" style list */
  listedPeople: ListedPerson[];
  /** Also create a character entity for each person in the list */
  splitList: boolean;
}

/* ---------- Classification ---------- */

/**
 * Rules by folder name. They only count if the folder STARTS with the word
 * ("Personajes", "Lugares del norte"…), so the novel's title
 * ("La ciudad sin sol") isn't mistaken for a places folder.
 */
const FOLDER_RULES: [RegExp, EntityType][] = [
  [/^(personaje|character|protagonist|reparto|cast\b|elenco)/i, EntityType.Character],
  [/^(familia|grupo|group|clan|linaje|casas\b)/i, EntityType.Group],
  [/^(lugar|location|place|geograf|ciudades|naciones|regi[oó]n|reinos|mundo|world|provincia|mapa)/i, EntityType.Place],
  [/^(facci[oó]n|faction|organizaci|[oó]rdenes|gremio|guild|ej[eé]rcito)/i, EntityType.Faction],
  [/^(evento|event|cronolog|timeline|l[ií]nea de tiempo)/i, EntityType.Event],
  [/^(objeto|item|artefact|artifact|reliquia)/i, EntityType.Item],
];

/** Names that indicate a group even when they're in the characters folder. */
const GROUP_NAME = /^(hermanos|hermanas|familia|casa|clan|linaje|los|las|family|house)\b/i;

/** Note names that are usually character lists. */
const PEOPLE_LIST_NAME = /^(personajes|characters|reparto|cast|elenco)$/i;

export function classify(file: Pick<MarkdownFile, "name" | "folder">): ImportKind {
  const segments = file.folder.split("/").filter(Boolean).reverse(); // from the deepest to the root
  for (const seg of segments) {
    for (const [re, type] of FOLDER_RULES) {
      if (re.test(seg.trim().replace(/^\d+[\s._-]*/, ""))) {
        if (type === EntityType.Character && GROUP_NAME.test(file.name.trim())) return EntityType.Group;
        return type;
      }
    }
  }
  return DocKind.Note;
}

/* ---------- Obsidian Markdown cleanup ---------- */

export function cleanMarkdown(src: string): string {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  for (let line of lines) {
    line = line.replace(/\s+$/, "");
    // Empty bullets ("+ ", "- ", "* ") → removed
    if (/^\s*[-+*]\s*$/.test(line)) continue;
    // "+ text" / "* text" → "- text" (keeps the indentation)
    line = line.replace(/^(\s*)[+*](\s+)(?=\S)/, "$1-$2");
    out.push(line);
  }
  return out
    .join("\n")
    // [[Note|alias]] → alias, [[Note]] → Note
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* ---------- "Role - Name" lists ---------- */

const BULLET = /^\s*[-+*]\s+(.*)$/;
const DASH_SPLIT = /\s+[-–—]\s*/;

/**
 * Detects lists like:
 *   + Regente - Corvin III Fenn
 *     + Hijo mayor - Lio Fenn
 *   + Juez mayor (Tribunales) -          ← no name yet: ignored
 */
export function parsePeopleList(content: string): ListedPerson[] {
  const people: ListedPerson[] = [];
  for (const raw of content.split("\n")) {
    const m = BULLET.exec(raw);
    if (!m) continue;
    const text = m[1].trim();
    const parts = text.split(DASH_SPLIT);
    if (parts.length < 2) continue;
    const name = parts[parts.length - 1].trim();
    const role = parts.slice(0, -1).join(" - ").trim();
    if (!name || !role) continue;
    people.push({ name, role });
  }
  return people;
}

/* ---------- Import plan ---------- */

export function buildImportPlan(files: MarkdownFile[], existingNames: Set<string>): ImportItem[] {
  return files.map((f) => {
    const kind = classify(f);
    const content = cleanMarkdown(f.content);
    const listedPeople = kind === DocKind.Note && PEOPLE_LIST_NAME.test(f.name.trim()) ? parsePeopleList(content) : [];
    const exists = existingNames.has(nameKey(kind, f.name));
    return {
      relPath: f.relPath,
      name: f.name.trim(),
      folder: f.folder,
      content,
      kind,
      include: !exists && (content.length > 0 || kind !== DocKind.Note),
      listedPeople,
      splitList: listedPeople.length > 0,
    };
  });
}

/** Key to detect duplicates: type + normalized name. */
export function nameKey(kind: ImportKind, name: string): string {
  return `${kind}:${name.trim().toLocaleLowerCase()}`;
}

/** Top-level folder (for grouping in the preview). */
export function topFolder(item: Pick<ImportItem, "folder">): string {
  return item.folder.split("/")[0] ?? "";
}
