import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html";
import { marked } from "marked";
import { findPendingMatches } from "./detectPending";
import { schemaExtensions } from "./extensions";
import { newMarkId } from "./markedText";
import { isRich, parseRichJSON } from "../lib/richText";

export { isRich } from "../lib/richText";

/** Reads a stored value: editor JSON, or old text/Markdown (converted). */
export function parseRich(value: string): JSONContent | null {
  if (!value) return null;
  if (isRich(value)) return parseRichJSON(value);
  return markdownToJSON(value);
}

export function serializeRich(doc: JSONContent | null): string {
  return doc ? JSON.stringify(doc) : "";
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Converts Markdown (e.g. Obsidian notes) to the editor format.
 * Hand-written pending markers (*pensar…*, (ver si…), TODO) are
 * turned into real pending marks.
 */
export function markdownToJSON(md: string, opts: { detectPending?: boolean } = {}): JSONContent {
  let text = md;
  // On import, text written as *pensar…* becomes pending
  const found = opts.detectPending === false ? [] : findPendingMatches(md);
  for (const m of [...found].sort((a, b) => b.start - a.start)) {
    const original = text.slice(m.start, m.end);
    const span = `<span data-pending="${newMarkId()}">${escapeHtml(m.text)}</span>`;
    text = text.slice(0, m.start) + (original.startsWith("(") ? `(${span})` : span) + text.slice(m.end);
  }
  // ==text== marks a pending item; \= is a literal "="
  text = text.replace(/(?<!\\)==(?=\S)(.+?)(?<=\S)(?<!\\)==/g, (_, inner: string) => `<span data-pending="${newMarkId()}">${inner}</span>`);
  const html = marked.parse(text, { async: false, gfm: true, breaks: true });
  return generateJSON(html, schemaExtensions);
}
