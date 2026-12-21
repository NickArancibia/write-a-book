import { useApp } from "../../store";
import type { DocMeta, Entity } from "../../model/types";

/**
 * Selector that keeps the previous list if none of its items changed in what the sidebar shows.
 * That way, typing in an entry or a chapter doesn't redraw the whole sidebar on every save.
 */
function keepUnlessShown<T>(pick: (s: ReturnType<typeof useApp.getState>) => T[], same: (a: T, b: T) => boolean) {
  let last: T[] | null = null;
  return (s: ReturnType<typeof useApp.getState>): T[] => {
    const next = pick(s);
    if (last && last !== next && last.length === next.length && next.every((x, i) => x === last![i] || same(last![i], x))) return last;
    last = next;
    return next;
  };
}
export const sidebarEntities = keepUnlessShown((s) => s.entities, (a: Entity, b: Entity) =>
  a.id === b.id && a.name === b.name && a.type === b.type && a.parentId === b.parentId && a.sort === b.sort
  && (a.folderId ?? null) === (b.folderId ?? null)
  // the places' icon comes from these fields
  && a.fields.icon === b.fields.icon && a.fields.kind === b.fields.kind);
export const sidebarDocs = keepUnlessShown((s) => s.docs, (a: DocMeta, b: DocMeta) =>
  a.id === b.id && a.kind === b.kind && a.title === b.title && a.parentId === b.parentId && a.sort === b.sort
  && (a.folderId ?? null) === (b.folderId ?? null) && a.status === b.status && a.format === b.format && a.chapterType === b.chapterType
  // shown checked in a free page's menu
  && a.pageNumbers === b.pageNumbers);
