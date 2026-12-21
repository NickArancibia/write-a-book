import { useApp } from "../store";
import { db, setDevDatabaseFactory } from "../data/db";
import { setDevBackups } from "../data/backups";
import { backupName } from "../model/backups";
import { setMeta } from "../data/repo";
import { MetaKey } from "../data/metaKeys";
import { markdownToJSON, serializeRich } from "../editor/convert";
import { TextMark } from "../editor/markedText";
import { useLang } from "../i18n";
import { sqlJsFactory } from "./sqljs";
import { DEFAULT_DAY_END, addDays, writingDay } from "../model/writing";
import { DEFAULT_TEXT_LANGUAGE, TextLanguage } from "../model/language";
import { EntityType } from "../model/entities";
import { RelationKind } from "../model/relations";
import { DocStatus, DocKind } from "../model/documents";
import { RegionShape } from "../model/types";

const rich = (md: string) => serializeRich(markdownToJSON(md));

/** The sample's text in the interface's language. */
type Translate = (es: string, en: string) => string;

/**
 * Straight sides turned into a natural-looking outline. Each side only depends on its own two ends, so two regions that
 * share one still fit together.
 */
function coastline(points: number[][]): number[][] {
  const noise = (x: number, y: number) => (Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) - 0.5;
  const split = (a: number[], b: number[], depth: number): number[][] => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (depth === 0 || length < 14) return [];
    const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const off = noise(Math.round(x), Math.round(y)) * 0.34;
    const mid = [x - (b[1] - a[1]) * off, y + (b[0] - a[0]) * off];
    return [...split(a, mid, depth - 1), mid, ...split(mid, b, depth - 1)];
  };
  return points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length];
    const forward = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
    return [a, ...(forward ? split(a, b, 5) : split(b, a, 5).reverse())];
  });
}

/** The first chapter: a scene break, a pending item and a comment, to see them all at once. */
function chapterOne(tr: Translate): string {
  type Node = Record<string, unknown>;
  const text = (t: string, mark?: Node): Node => ({ type: "text", text: t, ...(mark ? { marks: [mark] } : {}) });
  const p = (...content: (Node | string)[]): Node => ({ type: "paragraph", content: content.map((c) => (typeof c === "string" ? text(c) : c)) });
  const pending = { type: TextMark.Pending, attrs: { id: "sample-p" } };
  const comment = { type: TextMark.Comment, attrs: { id: "sample-c", text: tr("Ver si se puede hacer más claro", "See if this can be clearer") } };
  return JSON.stringify({ type: "doc", content: [
    p(tr("La niebla subía desde el puerto como cada mañana.", "The fog rose from the harbor as it did every morning.")),
    p(tr("Mara contó los escalones del faro: trescientos doce. ", "Mara counted the lighthouse steps: three hundred and twelve. "),
      text(tr("Pensar si son más.", "Decide if there are more."), pending),
      tr(" Los había subido de chica, de la mano de su padre, cuando arriba todavía ardía algo.", " She had climbed them as a girl, holding her father's hand, when something still burned at the top.")),
    p(tr("—Nadie sube desde hace años —dijo el guardián, sin levantarse de la silla.", "“Nobody has gone up in years,” said the keeper, without rising from his chair.")),
    p(tr("—Entonces nadie va a molestarme.", "“Then nobody will bother me.”")),
    p(text(tr("El viejo la miró como se mira a los que ya decidieron, y le alcanzó la lámpara.", "The old man looked at her the way one looks at people who have already decided, and handed her the lamp."), comment),
      tr(" Pesaba más de lo que parecía.", " It was heavier than it looked.")),
    { type: "horizontalRule" },
    p(tr("En lo alto, el viento silbaba entre los vidrios rotos. La ciudad, abajo, era apenas un puñado de luces que alguien se había olvidado de apagar.", "At the top, the wind whistled through the broken panes. The city below was barely a handful of lights someone had forgotten to put out.")),
  ] });
}

/**
 * Development only: opening the app in a browser with `#preview` creates a sample project
 * in an in-memory SQLite database (sql.js). Everything works as in the app, but is lost on reload.
 * `&lang=es|en` picks its language (and the interface's) and `&view=entity|note|pending|overview|import|map|relations|timeline|event|book|chapter|write|read` picks the initial screen.
 */
export async function seedPreview(view: string | null, lang: string | null) {
  if (lang === "es" || lang === "en") useLang.setState({ lang });
  const english = useLang.getState().lang === "en";
  const tr: Translate = (es, en) => (english ? en : es);
  const PATH = tr("/home/usuario/Documentos/Ejemplo.wab", "/home/user/Documents/Sample.wab");
  setDevDatabaseFactory(sqlJsFactory);
  setDevBackups([72, 49, 26, 5, 1].map((hours) => backupName(new Date(Date.now() - hours * 3_600_000))));
  // For headless tests: the app state (window.__wabStore.getState())
  (window as unknown as { __wabStore: typeof useApp }).__wabStore = useApp;
  const app = useApp.getState();
  await app.openProject(PATH); // creates the tables
  const now = new Date().toISOString();
  const ent = (id: string, type: string, name: string, parentId: string | null, fields: Record<string, string> = {}, notes = "", sort = 0) =>
    db().execute(
      `INSERT INTO entities (id, type, name, parent_id, fields, notes, notes_format, sort, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'rich', $7, $8, $8)`,
      [id, type, name, parentId, JSON.stringify(fields), notes, sort, now],
    );
  await ent("p1", EntityType.Character, "Mara Ilven", null, {
    role: tr("Capitana de la guardia", "Captain of the guard"), age: "34",
    personality: rich(tr("Desconfiada, leal hasta el extremo con los suyos. Habla poco y observa mucho.", "Wary, fiercely loyal to her own. Says little and sees a lot.")),
    motivation: rich(tr("Recuperar el nombre de su familia, perdido tras la caída de la ciudad alta (ver si fue traición o accidente).", "To win back her family's name, lost when the upper city fell (decide whether it was treason or an accident).")),
  });
  await ent("p2", EntityType.Character, "Teo Arrandel", null, {}, rich(tr("- Contrabandista del puerto\n- Le debe dinero a *pensar a quién*, todavía no lo decidí.", "- Smuggler at the harbor\n- Owes money to *decide who*, I haven't settled it yet.")));
  await ent("p3", EntityType.Character, tr("La Viuda Gris", "The Gray Widow"), null);
  await ent("p4", EntityType.Character, "Oren Ilven", null, { role: tr("Antiguo señor de la ciudad alta", "Former lord of the upper city") });
  await ent("p5", EntityType.Character, "Sela Ilven", null);
  await ent("p6", EntityType.Character, "Dario Ilven", null);
  await ent("p7", EntityType.Character, "Nima Arrandel", null);
  await ent("g1", EntityType.Group, tr("Familia Ilven", "The Ilven family"), null);
  await ent("l1", EntityType.Place, tr("Reino de Aster", "Kingdom of Aster"), null, { kind: tr("Nación", "Nation") }, "", 1);
  await ent("l2", EntityType.Place, tr("Provincia del Norte", "Northern Province"), "l1", { kind: tr("Provincia", "Province") }, "", 1);
  await ent("l3", EntityType.Place, tr("Valle Hondo", "Deep Valley"), "l1", { kind: tr("Provincia", "Province"), description: rich(tr("Valle fértil, *definir* quién gobierna desde la caída del sol.", "A fertile valley, *decide* who has ruled it since the sun went out.")) }, "", 2);
  await ent("l4", EntityType.Place, tr("Puerto Ceniza", "Ashport"), "l2", { kind: tr("Ciudad", "City") });
  await ent("l5", EntityType.Place, tr("Bastión Gris", "Gray Bastion"), "l3", { kind: tr("Fortaleza", "Fortress") });
  await ent("l6", EntityType.Place, tr("Río Lento", "Slow River"), "l1", { kind: tr("Río", "River") });
  await ent("l7", EntityType.Place, tr("Marca del Este", "Eastern March"), "l1", { kind: tr("Provincia", "Province") }, "", 3);
  await ent("f1", EntityType.Faction, tr("Orden del Faro", "Order of the Lighthouse"), null);
  await ent("v1", EntityType.Event, tr("La Gran Sombra", "The Great Shadow"), null, { date: tr("Hace trescientos años", "Three hundred years ago"), description: rich(tr("El sol deja de salir sobre la ciudad alta. Las familias se refugian en los anillos superiores.", "The sun stops rising over the upper city. The families take shelter in the highest rings.")) });
  await ent("v2", EntityType.Event, tr("Fundación de la Orden del Faro", "Founding of the Order of the Lighthouse"), null, { date: tr("Año 12 de la sombra", "Year 12 of the shadow") });
  await ent("v3", EntityType.Event, tr("Caída de la casa Ilven", "Fall of House Ilven"), null, { date: tr("Invierno del 290", "Winter of 290"), description: rich(tr("Oren pierde el título tras el incendio del archivo.", "Oren loses his title after the fire at the archive.")) });
  await ent("v4", EntityType.Event, tr("Mara vuelve al faro", "Mara returns to the lighthouse"), null, { date: tr("Primavera del 300", "Spring of 300") });
  await ent("v5", EntityType.Event, tr("El trato en el mercado", "The deal at the market"), null, { date: tr("Días después", "Days later") });

  const doc = (id: string, title: string, content: string, sort: number) =>
    db().execute(
      `INSERT INTO documents (id, kind, parent_id, title, format, content, sort, created_at, updated_at)
       VALUES ($1, 'note', NULL, $2, 'rich', $3, $4, $5, $5)`,
      [id, title, content, sort, now],
    );
  await doc("d1", tr("Trasfondo", "Background"), rich(tr("La ciudad perdió el sol hace trescientos años. Las familias altas se refugiaron en los anillos superiores (ver si conviene que sean siete u ocho anillos).\n\nEl Faro es lo único que sigue encendido. *Desarrollar quién lo mantiene y por qué.*", "The city lost the sun three hundred years ago. The high families took shelter in the upper rings (check whether seven or eight rings work better).\n\nThe Lighthouse is the only thing still lit. *Decide who keeps it, and why.*")), 1);
  const ms = (id: string, kind: string, parent: string | null, title: string, content: string, sort: number, status = "", synopsis = "") =>
    db().execute(
      `INSERT INTO documents (id, kind, parent_id, title, format, content, status, synopsis, sort, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'rich', $5, $6, $7, $8, $9, $9)`,
      [id, kind, parent, title, content, status, synopsis, sort, now],
    );
  await ms("b1", DocKind.Book, null, tr("El faro apagado", "The Dark Lighthouse"), rich(tr("Una capitana busca el nombre perdido de su familia en una ciudad sin sol.", "A captain searches for her family's lost name in a city without a sun.")), 10);
  // Free pages: a dedication and a part page without its number (centered text, as a writer would set it)
  const centered = (...lines: string[]) => JSON.stringify({ type: "doc", content: lines.map((text) =>
    ({ type: "paragraph", attrs: { textAlign: "center" }, content: text ? [{ type: "text", text, marks: [{ type: "italic" }] }] : [] })) });
  await ms("f1", DocKind.Chapter, "b1", tr("Dedicatoria", "Dedication"), centered("", "", "", tr("Para quien todavía sube escaleras a oscuras.", "For whoever still climbs stairs in the dark.")), 10.5);
  await ms("f2", DocKind.Chapter, "b1", tr("Parte I", "Part I"), JSON.stringify({ type: "doc", content: [
    ...Array.from({ length: 8 }, () => ({ type: "paragraph", attrs: { textAlign: "center" } })),
    { type: "heading", attrs: { level: 1, textAlign: "center" }, content: [{ type: "text", text: tr("PARTE I", "PART I") }] },
  ] }), 10.7);
  await db().execute("UPDATE documents SET chapter_type = 'free_page' WHERE id IN ('f1', 'f2')");
  await db().execute("UPDATE documents SET page_numbers = 0 WHERE id = 'f2'");
  await ms("c1", DocKind.Chapter, "b1", tr("La ciudad sin sol", "The City Without a Sun"), chapterOne(tr), 11, DocStatus.Draft, tr("Mara llega al faro abandonado", "Mara reaches the abandoned lighthouse"));
  await ms("c2", DocKind.Chapter, "b1", tr("El mercado de ceniza", "The Ash Market"), "", 12, "idea", "");
  await ms("s1", "scene", "c1", tr("Los escalones", "The Steps"), rich(tr("El viento silbaba entre las piedras.", "The wind whistled through the stones.")), 13);
  await doc("d2", tr("Ideas sueltas", "Loose ideas"), rich(tr("- Una escena en el mercado de ceniza\n- TODO: nombre para la moneda local", "- A scene at the ash market\n- TODO: a name for the local currency")), 2);

  await db().execute(
    `INSERT INTO maps (id, name, place_id, background, width, height, sort, created_at, updated_at)
     VALUES ('m1', $2, NULL, '', 1600, 1000, 1, $1, $1)`, [now, tr("Reino de Aster", "Kingdom of Aster")],
  );
  const region = (id: string, entityId: string, color: string, points: number[][], shape: RegionShape = RegionShape.Area) =>
    db().execute(
      `INSERT INTO map_regions (id, map_id, entity_id, points, color, shape, created_at, updated_at) VALUES ($1, 'm1', $2, $3, $4, $6, $5, $5)`,
      [id, entityId, JSON.stringify(points), color, now, shape],
    );
  const [north, valley, east] = [
    [[300, 150], [760, 110], [1250, 120], [1300, 330], [760, 470], [280, 420]],
    [[280, 420], [760, 470], [700, 880], [520, 900], [260, 640]],
    [[760, 470], [1300, 330], [1370, 560], [1180, 860], [700, 880]],
  ].map(coastline);
  await region("r1", "l2", "#7f9f6b", north);
  await region("r2", "l3", "#6f8fa3", valley);
  await region("r6", "l7", "#b08d57", east);
  await region("r3", "l4", "", [[1050, 230]], RegionShape.Point);
  await region("r4", "l5", "", [[470, 740]], RegionShape.Point);
  await region("r5", "l6", "#6f9fc0", [[1240, 160], [1100, 320], [960, 420], [860, 600], [820, 860]], RegionShape.Line);
  const rel = (id: string, from: string, to: string, kind: string) =>
    db().execute(`INSERT INTO relations (id, from_id, to_id, kind, note) VALUES ($1, $2, $3, $4, '')`, [id, from, to, kind]);
  await rel("x1", "p1", "l2", RelationKind.Rules);
  await rel("x2", "p2", "l2", RelationKind.LivesIn);
  await rel("x3", "p3", "l3", RelationKind.BornIn);
  // Relations between characters (family and others)
  await rel("k1", "p4", "p1", RelationKind.Parent);
  await rel("k2", "p5", "p1", RelationKind.Parent);
  await rel("k3", "p4", "p5", RelationKind.Partner);
  await rel("k4", "p4", "p6", RelationKind.Parent);
  await rel("k5", "p5", "p6", RelationKind.Parent);
  await rel("k6", "p2", "p7", RelationKind.Sibling);
  await rel("k7", "p1", "p2", RelationKind.Friend);
  await rel("k8", "p3", "p1", RelationKind.Enemy);
  await rel("k9", "p3", "p2", RelationKind.Liege);
  await rel("k10", "p4", "p3", RelationKind.Rival);
  // Timeline: event participants and chapters
  await rel("t1", "v1", "l1", RelationKind.Participant);
  await rel("t2", "v2", "f1", RelationKind.Participant);
  await rel("t3", "v3", "p4", RelationKind.Participant);
  await rel("t4", "v3", "p1", RelationKind.Participant);
  await rel("t5", "v3", "g1", RelationKind.Participant);
  await rel("t6", "v4", "p1", RelationKind.Participant);
  await rel("t7", "v4", "l4", RelationKind.Participant);
  await rel("t8", "v4", "c1", RelationKind.AppearsIn);
  await rel("t9", "v5", "p1", RelationKind.Participant);
  await rel("t10", "v5", "p2", RelationKind.Participant);
  await rel("t11", "v5", "c2", RelationKind.AppearsIn);
  await rel("t12", "v3", "c1", RelationKind.AppearsIn);
  await setMeta(MetaKey.Timeline, JSON.stringify({ items: [
    { kind: "era", id: "e1", name: tr("La era de la sombra", "The age of shadow") }, { kind: "event", id: "v1" }, { kind: "event", id: "v2" },
    { kind: "era", id: "e2", name: tr("Presente de la novela", "The novel's present") }, { kind: "event", id: "v3" }, { kind: "event", id: "v4" }, { kind: "event", id: "v5" },
  ] }));

  await setMeta(MetaKey.BookFormat, JSON.stringify({ language: english ? TextLanguage.EnglishUS : DEFAULT_TEXT_LANGUAGE }));

  // Daily goal: sample history for the last few weeks
  const today = writingDay(new Date(), DEFAULT_DAY_END);
  const days: Record<string, { words: number; goal: number }> = {};
  for (let i = 1; i < 110; i++) {
    const n = (i * 7919) % 13;
    if (n < 4) continue;
    days[addDays(today, -i)] = { words: i <= 5 ? 520 + n * 31 : n * 83, goal: 500 };
  }
  days[today] = { words: 320, goal: 500 };
  await setMeta(MetaKey.Writing, JSON.stringify({ goal: 500, dayEnd: DEFAULT_DAY_END, days }));

  await app.openProject(PATH); // reload with the data
  const sel =
    view === "map" ? { kind: "map" as const, id: "m1" }
    : view === "pending" ? { kind: "pending" as const }
    : view === "note" ? { kind: "doc" as const, id: "d1" }
    : view === "book" || view === "export" ? { kind: "doc" as const, id: "b1" }
    : view === "write" || view === "read" ? { kind: "manuscript" as const, book: "b1", mode: view as "write" | "read" }
    : view === "chapter" ? { kind: "doc" as const, id: "c1" }
    : view === "relations" ? { kind: "relations" as const }
    : view === "timeline" ? { kind: "timeline" as const }
    : view === "event" ? { kind: "entity" as const, id: "v3" }
    : view === "overview" || view === "import" ? null
    : { kind: "entity" as const, id: "p1" };
  useApp.getState().select(sel);
}
