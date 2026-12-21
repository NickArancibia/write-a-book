import { isRich, parseRichJSON } from "../lib/richText";
import type { JSONContent } from "@tiptap/core";
import type { DocMeta } from "./types";
import { DocKind } from "./documents";

/**
 * Scenes were removed from the app: each scene's text moves to the end of its chapter,
 * after a scene separator (and with its title in italics, if it had one).
 * Returns the new content of each affected chapter and the scenes to delete.
 */
export function mergeScenes(docs: DocMeta[], contents: Record<string, string>): {
  chapters: Map<string, string>;
  removed: string[];
  /** Scenes without a chapter (shouldn't happen): turned into notes so they aren't lost */
  orphans: string[];
} {
  const scenes = docs.filter((d) => d.kind === DocKind.Scene).sort((a, b) => a.sort - b.sort);
  const chapters = new Map<string, string>();
  const removed: string[] = [];
  const orphans: string[] = [];
  const blocks = (value: string | undefined): JSONContent[] => {
    if (!value) return [];
    if (!isRich(value)) return [{ type: "paragraph", content: [{ type: "text", text: value }] }];
    return parseRichJSON(value)?.content ?? [];
  };
  const isEmpty = (b: JSONContent[]) => b.every((n) => n.type === "paragraph" && !n.content?.length);

  for (const s of scenes) {
    const parent = docs.find((d) => d.id === s.parentId && d.kind === DocKind.Chapter);
    if (!parent) { orphans.push(s.id); continue; }
    const current = chapters.has(parent.id) ? blocks(chapters.get(parent.id)) : blocks(contents[parent.id]);
    const add: JSONContent[] = [];
    if (!isEmpty(current)) add.push({ type: "horizontalRule" });
    if (s.title.trim()) add.push({ type: "paragraph", content: [{ type: "text", text: s.title.trim(), marks: [{ type: "italic" }] }] });
    const sceneBlocks = blocks(contents[s.id]);
    if (!isEmpty(sceneBlocks)) add.push(...sceneBlocks);
    const merged = [...(isEmpty(current) ? [] : current), ...add];
    chapters.set(parent.id, JSON.stringify({ type: "doc", content: merged.length ? merged : [{ type: "paragraph" }] }));
    removed.push(s.id);
  }
  return { chapters, removed, orphans };
}
