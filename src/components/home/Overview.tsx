import { useMemo, useState } from "react";
import { BookText, Download, FileText, History, Map as MapIcon, Plus, StickyNote, UserPlus, FilePlus2, MapPlus, CircleCheck } from "lucide-react";
import { wordsOf } from "../../editor/words";
import { useApp } from "../../store";
import { ENTITY_ORDER, ENTITY_TYPES, EntityType } from "../../model/entities";
import { useLocale, useT } from "../../i18n";
import { findGaps, recentItems, relativeTime, type RecentItem } from "../../model/home";
import { usePendingEntries } from "../../hooks/usePendingEntries";
import { Badge, Button, Chip, Menu } from "../../ui";
import { DraftInput } from "../../editor/DraftInput";
import { BackupsDialog } from "../app/BackupsDialog";
import { ImportDialog } from "../import/ImportDialog";
import { WordImportDialog } from "../import/WordImportDialog";
import { PendingList } from "../pending/PendingList";
import { WritingCard } from "./WritingGoal";
import { SAMPLE_FILES } from "../../dev/sampleFiles";
import { DocKind } from "../../model/documents";
import { DOC_ICONS, docKindLabel } from "../docKinds";

const previewImport = import.meta.env.DEV && location.hash.includes("view=import");
const HOME_PENDING = 4;
const GAP_CHIPS = 6;

/** Project home: overview, what to continue, what's missing and shortcuts. */
export function Overview() {
  const t = useT();
  const locale = useLocale();
  const project = useApp((s) => s.project)!;
  const entities = useApp((s) => s.entities);
  const docs = useApp((s) => s.docs);
  const maps = useApp((s) => s.maps);
  const regions = useApp((s) => s.regions);
  const relations = useApp((s) => s.relations);
  const renameProject = useApp((s) => s.renameProject);
  const createEntity = useApp((s) => s.createEntity);
  const createDoc = useApp((s) => s.createDoc);
  const createMap = useApp((s) => s.createMap);
  const select = useApp((s) => s.select);
  const pendientes = usePendingEntries();
  const [importing, setImporting] = useState(previewImport);
  const [importingBook, setImportingBook] = useState(false);
  const [bringAt, setBringAt] = useState<{ x: number; y: number } | null>(null);
  const [backups, setBackups] = useState(false);

  const notes = docs.filter((d) => d.kind === DocKind.Note);
  const books = docs.filter((d) => d.kind === DocKind.Book);
  const contents = useApp((s) => s.contents);
  const manuscriptWords = useMemo(
    () => docs.filter((d) => d.kind === DocKind.Chapter).reduce((n, d) => n + wordsOf(contents[d.id]), 0),
    [docs, contents],
  );
  const hasWriting = useApp((s) => s.writing.goal > 0 || Object.keys(s.writing.days).length > 0);
  const showWriting = hasWriting || docs.some((d) => d.kind === DocKind.Chapter);
  const isEmpty = entities.length === 0 && docs.length === 0 && maps.length === 0;
  const recent = useMemo(() => recentItems(entities, docs, maps), [entities, docs, maps]);
  const gaps = useMemo(() => findGaps(entities, relations, regions, maps), [entities, relations, regions, maps]);
  const lastMap = useMemo(() => [...maps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0], [maps]);

  const stats = [
    { key: "books", Icon: BookText, count: books.length, label: t.manuscript.title, addLabel: t.manuscript.newBook, onAdd: () => void createDoc(DocKind.Book, "") },
    ...ENTITY_ORDER.map((type) => ({
      key: type, Icon: ENTITY_TYPES[type].icon, count: entities.filter((e) => e.type === type).length,
      label: t.types[type].plural, addLabel: t.types[type].create, onAdd: () => createEntity(type),
    })),
    { key: "maps", Icon: MapIcon, count: maps.length, label: t.map.maps, addLabel: t.map.newMap, onAdd: () => void createMap() },
    { key: "notes", Icon: StickyNote, count: notes.length, label: t.sidebar.notes, addLabel: t.sidebar.newNote, onAdd: () => createDoc(DocKind.Note, "") },
  ];

  const recentIcon = (r: RecentItem) => {
    if (r.kind === "map") return MapIcon;
    if (r.kind === "doc") return DOC_ICONS[r.docKind];
    return ENTITY_TYPES[r.type].icon;
  };
  const recentType = (r: RecentItem) =>
    r.kind === "map" ? t.home.mapLabel
    : r.kind === "doc" ? docKindLabel(t, r.docKind)
    : t.types[r.type].label;

  return (
    <div className="editor-page home">
      <header className="page-head">
        <Badge tone="neutral">{t.overview.chip}</Badge>
        {!isEmpty && (
          <div className="page-head__actions">
            <Button size="sm" variant="ghost" icon={<History size={14} />} onClick={() => setBackups(true)}>{t.backups.title}</Button>
            <Button size="sm" variant="ghost" icon={<Download size={14} />} aria-haspopup="menu" onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setBringAt({ x: r.left, y: r.bottom + 4 });
            }}>
              {t.bringIn.button}
            </Button>
          </div>
        )}
      </header>
      <DraftInput
        key={project.path}
        variant="display"
        className="page-title"
        placeholder={t.overview.titlePlaceholder}
        value={project.title}
        onCommit={renameProject}
      />
      {manuscriptWords > 0 && <p className="book-stats home-words">{t.manuscript.words(manuscriptWords, locale)}</p>}

      {isEmpty && (
        <div className="hero-card">
          <div>
            <h3>{t.overview.emptyTitle}</h3>
            <p>{t.overview.emptyBody}</p>
          </div>
          <div className="hero-card__actions">
            <Button variant="primary" icon={<FileText size={16} />} onClick={() => setImportingBook(true)}>{t.wordImport.title}</Button>
            <Button icon={<Download size={16} />} onClick={() => setImporting(true)}>{t.importer.button}</Button>
          </div>
        </div>
      )}

      {/* Overview */}
      <div className="home-stats">
        {stats.map(({ key, Icon, count, label, addLabel, onAdd }) => (
          <button key={key} type="button" className={`home-stat ${count ? "" : "is-zero"}`} onClick={onAdd} aria-label={addLabel}>
            <Icon size={15} />
            <span className="home-stat__num">{count}</span>
            <span className="home-stat__label">{label}</span>
            <span className="home-stat__add" aria-hidden="true"><Plus size={14} /></span>
          </button>
        ))}
      </div>

      {showWriting && <WritingCard />}

      <div className="home-grid">
        <div className="home-col">
          <section>
            <h4 className="section-label">{t.home.resume}</h4>
            {recent.length === 0 ? (
              <p className="home-muted">{t.home.nothingYet}</p>
            ) : (
              <ul className="home-recent">
                {recent.map((r) => {
                  const Icon = recentIcon(r);
                  return (
                    <li key={`${r.kind}:${r.id}`}>
                      <button onClick={() => select({ kind: r.kind, id: r.id })}>
                        <span className="home-recent__icon"><Icon size={15} /></span>
                        <span className="home-recent__title">{r.title || t.common.unnamed}</span>
                        <span className="home-recent__meta">{recentType(r)} · {relativeTime(r.updatedAt, locale)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {pendientes.length > 0 && (
            <section>
              <h4 className="section-label">{t.pend.title} · {pendientes.length}</h4>
              <PendingList entries={pendientes.slice(0, HOME_PENDING)} />
              {pendientes.length > HOME_PENDING && (
                <Button size="sm" variant="ghost" onClick={() => select({ kind: "pending" })}>
                  {t.pend.seeAll(pendientes.length)}
                </Button>
              )}
            </section>
          )}
        </div>

        <div className="home-col">
          {!isEmpty && (
            <section>
              <h4 className="section-label">{t.home.toComplete}</h4>
              {gaps.length === 0 ? (
                <p className="home-muted home-ok"><CircleCheck size={15} /> {t.home.allGood}</p>
              ) : (
                <div className="home-gaps">
                  {gaps.map((g) => (
                    <div key={g.kind} className="home-gap">
                      <div className="home-gap__title">{t.home.gaps[g.kind](g.entities.length)}</div>
                      <div className="chips">
                        {g.entities.slice(0, GAP_CHIPS).map((e) => {
                          const Icon = ENTITY_TYPES[e.type].icon;
                          return (
                            <Chip key={e.id} icon={<Icon size={13} />} onClick={() => select({ kind: "entity", id: e.id })}>
                              {e.name || t.common.unnamed}
                            </Chip>
                          );
                        })}
                        {g.entities.length > GAP_CHIPS && <span className="home-more">{t.home.more(g.entities.length - GAP_CHIPS)}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section>
            <h4 className="section-label">{t.home.quick}</h4>
            <div className="home-quick">
              <Button icon={<UserPlus size={15} />} onClick={() => createEntity(EntityType.Character)}>{t.types.character.create}</Button>
              <Button icon={<FilePlus2 size={15} />} onClick={() => createDoc(DocKind.Note, "")}>{t.sidebar.newNote}</Button>
              {lastMap ? (
                <Button icon={<MapIcon size={15} />} onClick={() => select({ kind: "map", id: lastMap.id })}>{t.home.openLastMap}</Button>
              ) : (
                <Button icon={<MapPlus size={15} />} onClick={() => void createMap()}>{t.map.newMap}</Button>
              )}
            </div>
          </section>
        </div>
      </div>

      {bringAt && (
        <Menu at={bringAt} ariaLabel={t.bringIn.button} onClose={() => setBringAt(null)} items={[
          { label: t.bringIn.word, icon: <FileText size={14} />, onSelect: () => setImportingBook(true) },
          { label: t.bringIn.obsidian, icon: <StickyNote size={14} />, onSelect: () => setImporting(true) },
        ]} />
      )}
      {importingBook && <WordImportDialog onClose={() => setImportingBook(false)} />}
      {backups && <BackupsDialog path={project.path} title={project.title} onClose={() => setBackups(false)} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} previewFiles={previewImport ? SAMPLE_FILES : undefined} />}
    </div>
  );
}
