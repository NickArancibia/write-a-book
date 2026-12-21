import type { JSONContent } from "@tiptap/core";

/**
 * Light helpers for stored texts, with no editor dependency (usable from the model and the store).
 * A stored text is either editor JSON (a TipTap document) or, in old data, plain text / Markdown.
 */

/** Is it an editor document (JSON) or old/plain text? */
export function isRich(value: string): boolean {
  return value.startsWith('{"type":"doc"');
}

/** Parses editor JSON; null if it isn't (or is broken). */
export function parseRichJSON(value: string | undefined): JSONContent | null {
  if (!value || !isRich(value)) return null;
  try { return JSON.parse(value) as JSONContent; } catch { return null; }
}

/** Text of an editor document, with a space between blocks (and for line breaks). */
export function docText(doc: JSONContent | null | undefined): string {
  if (!doc) return "";
  const out: string[] = [];
  const walk = (n: JSONContent) => {
    if (n.type === "text") out.push(n.text ?? "");
    else if (n.type === "hardBreak") out.push(" ");
    n.content?.forEach(walk);
    if (n.type !== "text") out.push(" ");
  };
  walk(doc);
  return out.join("");
}

/** Visible text of a stored value (editor JSON or plain text), with whitespace collapsed. */
export function plainText(value: string | undefined): string {
  if (!value) return "";
  const text = isRich(value) ? docText(parseRichJSON(value)) : value;
  return text.replace(/\s+/g, " ").trim();
}

/** The writer's reminders on the text (pending items and comments): not part of the book. */
const REMINDER_MARKS = ["pending", "comment"];

/** Copy of an editor document as it goes in the book: without pending items or comments (the text stays). */
export function withoutReminders(doc: JSONContent): JSONContent {
  const copy: JSONContent = { ...doc };
  if (doc.marks) {
    const marks = doc.marks.filter((m) => !REMINDER_MARKS.includes(m.type));
    if (marks.length) copy.marks = marks;
    else delete copy.marks;
  }
  if (doc.content) copy.content = doc.content.map(withoutReminders);
  return copy;
}
