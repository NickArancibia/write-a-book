import { useMemo } from "react";
import { BookOpen, GitCommitVertical } from "lucide-react";
import { useApp } from "../../store";
import { useLocale, useT } from "../../i18n";
import { ENTITY_ORDER, EntityType } from "../../model/entities";
import { chapterNumbers, numberedTitle } from "../../model/documents";
import type { DocMeta, Entity } from "../../model/types";
import { entityIcon } from "../../map/kinds";
import {
  chaptersOf, eventsWith, normalizeTimeline, participantsOf,
} from "../../model/timeline";
import { Button, type SelectOption } from "../../ui";
import { AddPicker, LinkName, RemoveLink } from "./LinkControls";
import { RelationKind } from "../../model/relations";
import { useEntityById } from "../../hooks/useEntities";
import { useBookChapters } from "../../hooks/useBookChapters";

/** Icon of an entry (places have their own) */
export function EntityIcon({ entity, size = 13 }: { entity: Entity; size?: number }) {
  const Icon = entityIcon(entity);
  return <Icon size={size} />;
}

/** Event entry: who takes part and which chapters it appears in. */
export function EventLinks({ eventId }: { eventId: string }) {
  const t = useT();
  const locale = useLocale();
  const entities = useApp((s) => s.entities);
  const relations = useApp((s) => s.relations);
  const addRelation = useApp((s) => s.addRelation);
  const select = useApp((s) => s.select);
  const books = useBookChapters();

  const byId = useEntityById();
  const people = participantsOf(eventId, relations).filter((r) => byId.has(r.toId));
  const linkedChapters = chaptersOf(eventId, relations);

  const chapterInfo = useMemo(() => {
    const m = new Map<string, { book: DocMeta; chapter: DocMeta; n: number | null }>();
    for (const { book, chapters } of books) {
      const numbers = chapterNumbers(chapters);
      for (const chapter of chapters) m.set(chapter.id, { book, chapter, n: numbers[chapter.id] });
    }
    return m;
  }, [books]);
  const shownChapters = linkedChapters.filter((r) => chapterInfo.has(r.toId));

  // To add: entries of every type except events, grouped by type and by name
  const participantOptions = useMemo<SelectOption[]>(() => {
    const taken = new Set(people.map((r) => r.toId));
    const out: SelectOption[] = [];
    for (const type of ENTITY_ORDER) {
      if (type === EntityType.Event) continue;
      const list = entities.filter((e) => e.type === type && !taken.has(e.id))
        .sort((a, b) => (a.name || "").localeCompare(b.name || "", locale));
      if (!list.length) continue;
      out.push({ value: `h:${type}`, label: t.types[type].plural, heading: true });
      for (const e of list) out.push({ value: e.id, label: e.name || t.common.unnamed });
    }
    return out;
  }, [entities, people, locale, t]);

  const chapterOptions = useMemo<SelectOption[]>(() => {
    const taken = new Set(linkedChapters.map((r) => r.toId));
    const out: SelectOption[] = [];
    for (const { book, chapters } of books) {
      const numbers = chapterNumbers(chapters);
      const available = chapters.filter((c) => !taken.has(c.id));
      if (!available.length) continue;
      out.push({ value: `h:${book.id}`, label: book.title || t.common.untitled, heading: true });
      for (const c of available) out.push({ value: c.id, label: numberedTitle(numbers[c.id], c.title || t.common.untitled) });
    }
    return out;
  }, [books, linkedChapters, t]);
  const anyChapter = books.some((b) => b.chapters.length > 0);

  return (
    <>
      <section className="entity-links">
        <h4 className="section-label">{t.timeline.participants}</h4>
        <div className="link-list">
          {people.length === 0 && <p className="link-empty">{t.timeline.noParticipants}</p>}
          {people.map((r) => {
            const e = byId.get(r.toId)!;
            return (
              <div key={r.id} className="link-row">
                <LinkName to={{ kind: "entity", id: e.id }}>
                  <EntityIcon entity={e} /> {e.name || t.common.unnamed}
                </LinkName>
                <span className="link-type">{t.types[e.type].label}</span>
                <RemoveLink relationId={r.id} label={t.timeline.remove} />
              </div>
            );
          })}
          {participantOptions.length > 0 && (
            <div className="link-add">
              <AddPicker label={t.timeline.addParticipant} options={participantOptions} searchThreshold={8}
                onAdd={(id) => addRelation(eventId, id, RelationKind.Participant)} />
            </div>
          )}
        </div>
      </section>

      <section className="entity-links">
        <h4 className="section-label">{t.timeline.appearsIn}</h4>
        <div className="link-list">
          {!anyChapter ? <p className="link-empty">{t.timeline.noChaptersYet}</p>
            : shownChapters.length === 0 && <p className="link-empty">{t.timeline.noChapters}</p>}
          {shownChapters.map((r) => {
            const { book, chapter, n } = chapterInfo.get(r.toId)!;
            return (
              <div key={r.id} className="link-row">
                <LinkName to={{ kind: "doc", id: chapter.id }}>
                  <BookOpen size={13} /> {numberedTitle(n, chapter.title || t.common.untitled)}
                </LinkName>
                <span className="link-type">{book.title || t.common.untitled}</span>
                <RemoveLink relationId={r.id} label={t.timeline.remove} />
              </div>
            );
          })}
          {chapterOptions.length > 0 && (
            <div className="link-add">
              <AddPicker label={t.timeline.addChapter} options={chapterOptions} searchThreshold={10}
                onAdd={(id) => addRelation(eventId, id, RelationKind.AppearsIn)} />
            </div>
          )}
        </div>
        <div className="link-footer">
          <Button size="sm" variant="ghost" icon={<GitCommitVertical size={14} />} onClick={() => select({ kind: "timeline", event: eventId })}>
            {t.timeline.seeOnTimeline}
          </Button>
        </div>
      </section>
    </>
  );
}

/** Entry of any other type: the events it takes part in (if any), in chronological order. */
export function EventsOf({ entityId }: { entityId: string }) {
  const t = useT();
  const entities = useApp((s) => s.entities);
  const relations = useApp((s) => s.relations);
  const timeline = useApp((s) => s.timeline);
  const select = useApp((s) => s.select);

  const list = useMemo(() => {
    const mine = eventsWith(entityId, relations);
    if (!mine.size) return [];
    const events = entities.filter((e) => e.type === EntityType.Event);
    const byId = new Map(events.map((e) => [e.id, e]));
    return normalizeTimeline(timeline, events)
      .filter((it) => it.kind === "event" && mine.has(it.id))
      .map((it) => byId.get(it.id)!);
  }, [entityId, entities, relations, timeline]);

  if (!list.length) return null;
  return (
    <section className="entity-links">
      <h4 className="section-label">{t.timeline.eventsOf}</h4>
      <ol className="event-mini">
        {list.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => select({ kind: "entity", id: e.id })}>
              <span className="event-mini__dot" aria-hidden="true" />
              <span className="event-mini__name">{e.name || t.common.unnamed}</span>
              {e.fields.date && <span className="event-mini__date">{e.fields.date}</span>}
            </button>
          </li>
        ))}
      </ol>
      <div className="link-footer">
        <Button size="sm" variant="ghost" icon={<GitCommitVertical size={14} />} onClick={() => select({ kind: "timeline", who: entityId })}>
          {t.timeline.seeTimelineOf}
        </Button>
      </div>
    </section>
  );
}
