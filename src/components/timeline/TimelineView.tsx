import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext, DragOverlay, pointerWithin, useDraggable, useDroppable,
  type DragEndEvent, type DragMoveEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { BookOpen, ChevronDown, ChevronRight, CornerUpRight, GitCommitVertical, GripVertical, Layers, Plus, Trash2, X } from "lucide-react";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { newId } from "../../data/repo";
import { chapterNumbers, numberedTitle } from "../../model/documents";
import type { DocMeta, Entity, Relation } from "../../model/types";
import { plainText } from "../../lib/richText";
import { dropPosition, usePointerSensors } from "../../lib/dnd";
import { ENTITY_ORDER, EntityType, EntityField } from "../../model/entities";
import {
  chaptersOf, eraOfEvents, eventsWith, insertEvent, itemKey, moveItem, normalizeTimeline,
  participantsOf, type TimelineItem,
} from "../../model/timeline";
import { DraftInput } from "../../editor/DraftInput";
import { EntityIcon } from "../entity/EventLinks";
import { useBookChapters } from "../../hooks/useBookChapters";
import { Button, ConfirmDialog, Field, IconButton, Select, type SelectOption } from "../../ui";
import { RelationKind } from "../../model/relations";
import { useEntitiesOfType, useEntityById } from "../../hooks/useEntities";

type Era = Extract<TimelineItem, { kind: "era" }>;
type Drop = { key: string; mark: "before" | "after" };

/** Participants shown on a card before summarizing the rest as "+N" */
const MAX_CHIPS = 6;

/**
 * Timeline: the events (entries of type event) in the order they happen, with optional eras
 * as separators. Reordered by dragging the handle. It also shows a book's plot (the
 * events of each chapter, in the order they're told) and can be filtered by an entry.
 */
export function TimelineView({ who, book, event: focusEvent }: { who?: string; book?: string; event?: string }) {
  const t = useT();
  const entities = useApp((s) => s.entities);
  const relations = useApp((s) => s.relations);
  const timeline = useApp((s) => s.timeline);
  const setTimeline = useApp((s) => s.setTimeline);
  const createEntity = useApp((s) => s.createEntity);
  const deleteEntity = useApp((s) => s.deleteEntity);
  const addRelation = useApp((s) => s.addRelation);
  const select = useApp((s) => s.select);
  const books = useBookChapters();
  const [justCreated, setJustCreated] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  /** Event waiting for the user to confirm its deletion */
  const [deleting, setDeleting] = useState<Entity | null>(null);
  const sensors = usePointerSensors();

  const events = useEntitiesOfType(EntityType.Event);
  const byId = useEntityById();
  const items = useMemo(() => normalizeTimeline(timeline, events), [timeline, events]);
  const eraOf = useMemo(() => eraOfEvents(items), [items]);
  const bookEntry = books.find((b) => b.book.id === book);
  const whoEntity = who ? byId.get(who) : undefined;
  const mine = useMemo(() => (whoEntity ? eventsWith(whoEntity.id, relations) : null), [whoEntity, relations]);
  const visible = (id: string) => !mine || mine.has(id);
  const canDrag = !bookEntry && !mine;

  const save = (next: TimelineItem[]) => setTimeline({ items: next });
  const go = (patch: { who?: string; book?: string }) => select({ kind: "timeline", who, book, ...patch });

  // When arriving from an event's entry: show it (and expand its era if it was collapsed)
  useEffect(() => {
    if (!focusEvent) return;
    const era = eraOf.get(focusEvent);
    if (era?.collapsed) save(items.map((it) => (it === era ? { ...era, collapsed: undefined } : it)));
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-event="${focusEvent}"]`);
      el?.scrollIntoView({ block: "center" });
      el?.classList.add("is-flash");
    });
    // Only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusEvent]);

  // Newly created item: move the cursor to its name (it mounts before we know it's new, hence no `autoFocus`)
  useEffect(() => {
    if (!justCreated) return;
    const input = document.querySelector<HTMLInputElement>(`[data-item="${justCreated}"] input[data-name]`);
    input?.scrollIntoView({ block: "nearest" });
    input?.focus();
  }, [justCreated]);

  /* ---------- Create ---------- */

  const newEvent = async (eraId: string | null) => {
    const id = await createEntity(EntityType.Event, null, { open: false });
    if (!id) return;
    const s = useApp.getState();
    const fresh = normalizeTimeline(s.timeline, s.entities.filter((e) => e.type === EntityType.Event));
    save(insertEvent(fresh, id, eraId));
    // Filtering by someone: the new event already has them as a participant (otherwise it would vanish from the view)
    if (whoEntity) addRelation(id, whoEntity.id, RelationKind.Participant);
    setJustCreated(id);
  };

  const newEra = () => {
    const era: Era = { kind: "era", id: newId(), name: "" };
    // The first era goes at the very top, so the existing events end up inside it
    const hasEras = items.some((it) => it.kind === "era");
    save(hasEras ? [...items, era] : [era, ...items]);
    setJustCreated(era.id);
  };

  const patchEra = (id: string, patch: Partial<Era>) => {
    const fresh = normalizeTimeline(useApp.getState().timeline, events);
    save(fresh.map((it) => (it.kind === "era" && it.id === id ? { ...it, ...patch } : it)));
  };
  const removeEra = (id: string) => save(items.filter((it) => !(it.kind === "era" && it.id === id)));
  /** Deletes the event entry (and its relations) and takes it out of the timeline order */
  const removeEvent = (id: string) => {
    save(normalizeTimeline(useApp.getState().timeline, events).filter((it) => !(it.kind === "event" && it.id === id)));
    void deleteEntity(id);
  };

  /* ---------- Drag ---------- */

  const onDragStart = (ev: DragStartEvent) => setDragging(String(ev.active.id));
  /** Where it would land: before or after the row under the pointer */
  const dropAt = (ev: DragMoveEvent | DragEndEvent): Drop | null => {
    if (!ev.over || ev.over.id === ev.active.id) return null;
    return { key: String(ev.over.id), mark: dropPosition(ev, ev.over.rect) };
  };
  const onDragMove = (ev: DragMoveEvent) => setDrop(dropAt(ev));
  const onDragEnd = (ev: DragEndEvent) => {
    const target = dropAt(ev) ?? drop;
    setDragging(null);
    setDrop(null);
    if (target) save(moveItem(items, String(ev.active.id), target.key, target.mark));
  };

  /* ---------- Controls ---------- */

  const orderOptions: SelectOption[] = [
    { value: "", label: t.timeline.chrono },
    ...books.filter((b) => b.chapters.length > 0).map((b) => ({ value: b.book.id, label: t.timeline.bookOrder(b.book.title || t.common.untitled) })),
  ];
  const whoOptions = useMemo<SelectOption[]>(() => {
    const involved = new Set(relations.filter((r) => r.kind === RelationKind.Participant).map((r) => r.toId));
    if (who) involved.add(who);
    const out: SelectOption[] = [{ value: "", label: t.timeline.everyone }];
    for (const type of ENTITY_ORDER) {
      const list = entities.filter((e) => e.type === type && involved.has(e.id)).sort((a, b) => a.name.localeCompare(b.name));
      if (!list.length) continue;
      out.push({ value: `h:${type}`, label: t.types[type].plural, heading: true });
      for (const e of list) out.push({ value: e.id, label: e.name || t.common.unnamed });
    }
    return out;
  }, [entities, relations, who, t]);

  /* ---------- Content ---------- */

  const card = (id: string, opts: { era?: boolean; draggable?: boolean }) => {
    const e = byId.get(id);
    if (!e) return null;
    return (
      <Row key={`event:${id}`} id={`event:${id}`} drop={drop} draggable={!!opts.draggable} kind="event">
        {(handle) => (
          <EventCard event={e} relations={relations} byId={byId} books={books} handle={handle}
            eraName={opts.era ? eraOf.get(id)?.name : undefined} onDelete={() => setDeleting(e)} />
        )}
      </Row>
    );
  };

  let body: React.ReactNode;
  if (events.length === 0 && !items.some((it) => it.kind === "era")) {
    body = (
      <div className="timeline-empty">
        <GitCommitVertical size={28} strokeWidth={1.4} />
        <h3>{t.timeline.emptyTitle}</h3>
        <p>{t.timeline.empty}</p>
        <Button variant="primary" onClick={() => void newEvent(null)}>{t.timeline.newEvent}</Button>
      </div>
    );
  } else if (bookEntry) {
    // A book's plot: chapter by chapter, with each one's events in chronological order
    const order = new Map(items.map((it, i) => [itemKey(it), i]));
    const numbers = chapterNumbers(bookEntry.chapters);
    const groups = bookEntry.chapters.map((c) => ({
      chapter: c, n: numbers[c.id],
      events: relations.filter((r) => r.toId === c.id && r.kind === RelationKind.AppearsIn && byId.get(r.fromId)?.type === EntityType.Event && visible(r.fromId))
        .map((r) => r.fromId)
        .filter((id, k, all) => all.indexOf(id) === k)
        .sort((a, b) => (order.get(`event:${a}`) ?? 0) - (order.get(`event:${b}`) ?? 0)),
    })).filter((g) => g.events.length > 0);
    body = groups.length === 0 ? <p className="timeline-note">{t.timeline.bookEmpty}</p> : (
      <div className="timeline">
        {groups.map((g) => (
          <div key={g.chapter.id} className="timeline-group">
            <button type="button" className="timeline-chapter" onClick={() => select({ kind: "doc", id: g.chapter.id })}>
              <span className="timeline-chapter__num">{g.n === null ? t.manuscript.freePage : t.timeline.chapter(g.n)}</span>
              <span className="timeline-chapter__title">{g.chapter.title || t.common.untitled}</span>
            </button>
            {g.events.map((id) => card(id, { era: true }))}
          </div>
        ))}
      </div>
    );
  } else {
    // Chronological: eras as headings; with a filter, only the eras that have something to show
    const rows: React.ReactNode[] = [];
    let era: Era | null = null;
    let eraRows: React.ReactNode[] = [];
    let eraCount = 0;
    const flush = () => {
      if (era) {
        if (!mine || eraCount > 0) {
          const e: Era = era;
          const count = eraCount;
          rows.push(
            <Row key={`era:${e.id}`} id={`era:${e.id}`} drop={drop} draggable={canDrag} kind="era">
              {(handle) => (
                <EraHead era={e} count={count} handle={handle}
                  onToggle={() => patchEra(e.id, { collapsed: e.collapsed ? undefined : true })}
                  onRename={(name) => patchEra(e.id, { name })}
                  onAdd={mine ? undefined : () => void newEvent(e.id)}
                  onRemove={() => removeEra(e.id)} />
              )}
            </Row>,
          );
          if (!e.collapsed) rows.push(...eraRows);
        }
      } else rows.push(...eraRows);
      eraRows = [];
      eraCount = 0;
    };
    for (const it of items) {
      if (it.kind === "era") { flush(); era = it; continue; }
      if (!visible(it.id)) continue;
      eraCount++;
      eraRows.push(card(it.id, { draggable: canDrag }));
    }
    flush();
    body = mine && mine.size === 0
      ? <p className="timeline-note">{t.timeline.whoEmpty(whoEntity?.name || t.common.unnamed)}</p>
      : <div className="timeline">{rows}</div>;
  }

  const draggedItem = dragging ? items.find((it) => itemKey(it) === dragging) : undefined;

  return (
    <div className="editor-page timeline-page">
      <header className="page-head">
        <h1 className="timeline-title">{t.timeline.title}</h1>
        {!bookEntry && (
          <div className="page-head__actions">
            {!mine && <Button size="sm" variant="ghost" icon={<Layers size={14} />} onClick={newEra}>{t.timeline.newEra}</Button>}
            <Button size="sm" icon={<Plus size={14} />} onClick={() => void newEvent(null)}>{t.timeline.newEvent}</Button>
          </div>
        )}
      </header>
      <p className="page-hint">{t.timeline.hint}</p>

      {(orderOptions.length > 1 || whoOptions.length > 1) && (
        <div className="timeline-controls">
          {orderOptions.length > 1 && (
            <Field as="div" label={t.timeline.order}>
              <Select value={bookEntry ? bookEntry.book.id : ""} options={orderOptions} searchThreshold={99}
                onChange={(v) => go({ book: v || undefined })} />
            </Field>
          )}
          {whoOptions.length > 1 && (
            <Field as="div" label={t.timeline.who}>
              <Select value={whoEntity ? whoEntity.id : ""} options={whoOptions} searchThreshold={10}
                searchPlaceholder={t.sidebar.search} onChange={(v) => go({ who: v || undefined })} />
            </Field>
          )}
          {mine && !bookEntry && <p className="timeline-controls__note">{t.timeline.filtered}</p>}
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={onDragStart} onDragMove={onDragMove}
        onDragEnd={onDragEnd} onDragCancel={() => { setDragging(null); setDrop(null); }}>
        {body}
        <DragOverlay dropAnimation={null}>
          {draggedItem && (
            <div className={`timeline-ghost ${draggedItem.kind === "era" ? "timeline-ghost--era" : ""}`}>
              {draggedItem.kind === "era" ? (draggedItem.name || t.timeline.eraPlaceholder) : (byId.get(draggedItem.id)?.name || t.common.unnamed)}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {deleting && (
        <ConfirmDialog
          title={t.timeline.deleteEventTitle}
          message={t.common.deleteForever(deleting.name || t.common.unnamed)}
          confirmLabel={t.common.delete}
          cancelLabel={t.common.cancel}
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => { removeEvent(deleting.id); setDeleting(null); }}
        />
      )}
    </div>
  );
}

/** Row that is both draggable and a drop target. `handle` goes on the grip: the rest of the row stays editable. */
function Row({ id, kind, drop, draggable, children }: {
  id: string; kind: "event" | "era"; drop: Drop | null; draggable: boolean;
  children: (handle: React.HTMLAttributes<HTMLElement> | null) => React.ReactNode;
}) {
  const drag = useDraggable({ id, disabled: !draggable });
  const target = useDroppable({ id, disabled: !draggable });
  const mark = drop?.key === id ? drop.mark : null;
  const setDrag = drag.setNodeRef, setTarget = target.setNodeRef;
  const ref = useCallback((el: HTMLDivElement | null) => { setDrag(el); setTarget(el); }, [setDrag, setTarget]);
  return (
    <div
      ref={ref}
      className={`timeline-row timeline-row--${kind} ${drag.isDragging ? "is-dragging" : ""} ${mark ? `drop-${mark}` : ""}`}
    >
      {children(draggable ? { ...drag.attributes, ...drag.listeners } : null)}
    </div>
  );
}

function Handle({ handle }: { handle: React.HTMLAttributes<HTMLElement> | null }) {
  const t = useT();
  if (!handle) return null;
  return (
    <span className="timeline-handle" aria-label={t.timeline.drag} {...handle}>
      <GripVertical size={14} />
    </span>
  );
}

function EraHead({ era, count, handle, onToggle, onRename, onAdd, onRemove }: {
  era: Era; count: number; handle: React.HTMLAttributes<HTMLElement> | null;
  onToggle: () => void; onRename: (name: string) => void; onAdd?: () => void; onRemove: () => void;
}) {
  const t = useT();
  return (
    <div className="timeline-era" data-item={era.id}>
      <Handle handle={handle} />
      <IconButton className="timeline-icon" label={era.collapsed ? t.sidebar.expand : t.sidebar.collapse}
        icon={era.collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />} onClick={onToggle} />
      <DraftInput key={era.id} variant="bare" className="timeline-era__name" value={era.name}
        placeholder={t.timeline.eraPlaceholder} data-name onCommit={onRename} />
      <span className="timeline-era__count">{t.timeline.eraCount(count)}</span>
      <span className="timeline-era__actions">
        {onAdd && <IconButton className="timeline-icon" label={t.timeline.addHere} icon={<Plus size={14} />} onClick={onAdd} />}
        <IconButton className="timeline-icon" label={t.timeline.deleteEra} icon={<X size={14} />} onClick={onRemove} />
      </span>
    </div>
  );
}

function EventCard({ event, relations, byId, books, handle, eraName, onDelete }: {
  event: Entity; relations: Relation[]; byId: Map<string, Entity>;
  books: { book: DocMeta; chapters: DocMeta[] }[];
  handle: React.HTMLAttributes<HTMLElement> | null; eraName?: string;
  onDelete: () => void;
}) {
  const t = useT();
  const updateEntity = useApp((s) => s.updateEntity);
  const setEntityField = useApp((s) => s.setEntityField);
  const select = useApp((s) => s.select);
  const id = event.id;
  const setDate = (date: string) => setEntityField(id, EntityField.Date, date);
  const people = participantsOf(id, relations).map((r) => byId.get(r.toId)).filter((e): e is Entity => !!e);
  // "3. Chapter title" (prefixed with the book only if there is more than one)
  const manyBooks = books.filter((b) => b.chapters.length > 0).length > 1;
  const chapters = chaptersOf(id, relations).flatMap((r) => {
    for (const b of books) {
      const chapter = b.chapters.find((c) => c.id === r.toId);
      if (!chapter) continue;
      const label = numberedTitle(chapterNumbers(b.chapters)[chapter.id], chapter.title || t.common.untitled);
      return [{ id: r.toId, label: manyBooks ? `${b.book.title || t.common.untitled} · ${label}` : label }];
    }
    return [];
  });
  const summary = plainText(event.fields.description);

  return (
    <article className="timeline-event" data-event={id} data-item={id}>
      <span className="timeline-event__dot" aria-hidden="true" />
      <div className="timeline-event__body">
        <div className="timeline-event__top">
          <DraftInput key={`d:${id}`} variant="bare" className="timeline-event__date" value={event.fields.date ?? ""}
            placeholder={t.timeline.datePlaceholder} onCommit={setDate} />
          {eraName && <span className="timeline-event__era">{eraName}</span>}
          <span className="timeline-event__tools">
            <Handle handle={handle} />
            <IconButton className="timeline-icon" label={t.timeline.open} icon={<CornerUpRight size={14} />} onClick={() => select({ kind: "entity", id })} />
            <IconButton className="timeline-icon" tone="danger" label={t.timeline.deleteEvent} icon={<Trash2 size={14} />} onClick={onDelete} />
          </span>
        </div>
        <DraftInput key={`n:${id}`} variant="bare" className="timeline-event__name" value={event.name}
          placeholder={t.types.event.namePlaceholder} data-name onCommit={(name) => updateEntity(id, { name })} />
        {summary && <p className="timeline-event__summary">{summary}</p>}
        {(people.length > 0 || chapters.length > 0) && (
          <div className="timeline-event__links">
            {people.slice(0, MAX_CHIPS).map((p) => (
              <button key={p.id} type="button" className="timeline-chip" onClick={() => select({ kind: "entity", id: p.id })}>
                <EntityIcon entity={p} size={12} /> {p.name || t.common.unnamed}
              </button>
            ))}
            {people.length > MAX_CHIPS && <span className="timeline-chip timeline-chip--more">+{people.length - MAX_CHIPS}</span>}
            {chapters.map((c) => (
              <button key={c.id} type="button" className="timeline-chip timeline-chip--chapter" onClick={() => select({ kind: "doc", id: c.id })}>
                <BookOpen size={12} /> {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
