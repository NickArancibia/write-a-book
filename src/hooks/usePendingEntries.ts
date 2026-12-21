import { useDeferredValue, useMemo } from "react";
import { useApp, type Target } from "../store";
import type { DocKind } from "../model/documents";
import { useT } from "../i18n";
import { ENTITY_ORDER, NOTES_FIELD, richFieldKeys, type EntityType } from "../model/entities";
import { TextMark, createMarkScanner } from "../editor/markedText";
import { collectPending, type PendingInfo } from "../editor/pending";

export interface PendingEntry {
  key: string;
  target: Target;
  entityType: EntityType | null;
  /** For documents: note, book, chapter or scene */
  docKind: DocKind | null;
  title: string;
  field: string;
  fieldLabel: string;
  info: PendingInfo;
}

const scan = createMarkScanner(TextMark.Pending, collectPending);

/** All to-dos marked in the project: notes first, then entities by type and name. */
export function usePendingEntries(): PendingEntry[] {
  const t = useT();
  const entities = useDeferredValue(useApp((s) => s.entities));
  const docs = useDeferredValue(useApp((s) => s.docs));
  const contents = useDeferredValue(useApp((s) => s.contents));

  return useMemo(() => {
    const out: PendingEntry[] = [];
    for (const d of docs) {
      for (const info of scan(contents[d.id])) {
        out.push({
          key: `${d.id}:${info.id}`, target: { kind: "doc", id: d.id }, entityType: null, docKind: d.kind,
          title: d.title || t.common.untitled, field: "content", fieldLabel: t.pend.content, info,
        });
      }
    }
    const sorted = [...entities].sort(
      (a, b) => ENTITY_ORDER.indexOf(a.type) - ENTITY_ORDER.indexOf(b.type) || a.name.localeCompare(b.name),
    );
    for (const e of sorted) {
      for (const key of richFieldKeys(e.type)) {
        for (const info of scan(key === NOTES_FIELD ? e.notes : e.fields[key])) {
          out.push({
            key: `${e.id}:${info.id}`, target: { kind: "entity", id: e.id }, entityType: e.type, docKind: null,
            title: e.name || t.common.unnamed, field: key,
            fieldLabel: key === NOTES_FIELD ? t.entity.freeNotes : (t.fields[e.type][key]?.label ?? key),
            info,
          });
        }
      }
    }
    return out;
  }, [entities, docs, contents, t]);
}
