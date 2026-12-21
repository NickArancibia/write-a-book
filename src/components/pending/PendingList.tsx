import { useMemo, useState } from "react";
import { groupBy } from "../../lib/collections";
import { useApp } from "../../store";
import { useT } from "../../i18n";
import { ENTITY_TYPES } from "../../model/entities";
import type { PendingEntry } from "../../hooks/usePendingEntries";
import { Checkbox } from "../../ui";
import { DocKind } from "../../model/documents";
import { DOC_ICONS, docKindLabel } from "../docKinds";

interface Props {
  entries: PendingEntry[];
  /** Group by entry/note (full view) or flat list with the source on each item (home) */
  grouped?: boolean;
}

export function PendingList({ entries, grouped = false }: Props) {
  const t = useT();
  const goTo = useApp((s) => s.goTo);
  const resolvePending = useApp((s) => s.resolvePending);
  const [resolving, setResolving] = useState<Set<string>>(new Set());

  const resolve = (p: PendingEntry) => {
    setResolving((s) => new Set(s).add(p.key));
    // Let the checkmark show for a moment before it disappears
    setTimeout(() => resolvePending(p.target, p.field, p.info.id), 420);
  };

  const groups = useMemo(() => {
    if (!grouped) return [entries];
    return [...groupBy(entries, (e) => e.target.id).values()];
  }, [entries, grouped]);

  const source = (p: PendingEntry) => {
    if (p.entityType) return { Icon: ENTITY_TYPES[p.entityType].icon, type: t.types[p.entityType].label };
    const kind = p.docKind ?? DocKind.Note;
    return { Icon: DOC_ICONS[kind], type: docKindLabel(t, kind) };
  };

  const item = (p: PendingEntry) => {
    const { Icon } = source(p);
    const done = resolving.has(p.key);
    return (
      <li key={p.key} className={`pend-item ${done ? "is-done" : ""}`}>
        <Checkbox checked={done} onChange={() => !done && resolve(p)} ariaLabel={t.pend.resolve} />
        <button
          className="pend-item__body"
          onClick={() => goTo(p.target, { field: p.field, markId: p.info.id })}
        >
          {!grouped && (
            <span className="pend-item__source">
              <Icon size={12} /> {p.title}
              {p.target.kind === "entity" && <span className="pend-item__field">· {p.fieldLabel}</span>}
            </span>
          )}
          <span className="pend-item__text">
            {p.info.before}
            <span className="pending-mark">{p.info.text}</span>
            {p.info.after}
          </span>
        </button>
        {grouped && p.target.kind === "entity" && <span className="pend-item__field">{p.fieldLabel}</span>}
      </li>
    );
  };

  if (!grouped) return <ul className="pend-list">{entries.map(item)}</ul>;

  return (
    <div className="pend-groups">
      {groups.map((items) => {
        const first = items[0];
        const { Icon, type } = source(first);
        return (
          <section key={first.target.id}>
            <header className="pend-group__head">
              <Icon size={15} />
              <span className="pend-group__title">{first.title}</span>
              <span className="pend-group__type">{type}</span>
            </header>
            <ul className="pend-list">{items.map(item)}</ul>
          </section>
        );
      })}
    </div>
  );
}
