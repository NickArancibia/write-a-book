import type { JSONContent } from "@tiptap/core";

type Mark = NonNullable<JSONContent["marks"]>[number];

/** Escapes text for XML (XHTML is XML: every entity must be valid). */
export const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A CSS length in px from the editor (e.g. "24px") relative to the book's size, so readers can scale it. */
const relativeSize = (value: unknown, bookSize: number) => {
  const px = parseFloat(String(value));
  return Number.isFinite(px) && px > 0 ? `${+(px / bookSize).toFixed(3)}em` : null;
};

function wrap(text: string, marks: Mark[], bookSize: number): string {
  let s = text;
  const has = (t: string) => marks.find((m) => m.type === t);
  if (has("code")) s = `<code>${s}</code>`;
  if (has("bold")) s = `<strong>${s}</strong>`;
  if (has("italic")) s = `<em>${s}</em>`;
  if (has("underline")) s = `<u>${s}</u>`;
  if (has("strike")) s = `<s>${s}</s>`;
  const hl = has("highlight");
  if (hl) s = `<mark${hl.attrs?.color ? ` style="background-color: ${xmlEscape(String(hl.attrs.color))}"` : ""}>${s}</mark>`;
  const ts = has("textStyle");
  if (ts?.attrs) {
    const style: string[] = [];
    if (ts.attrs.fontFamily) style.push(`font-family: ${ts.attrs.fontFamily}`);
    const size = relativeSize(ts.attrs.fontSize, bookSize);
    if (size) style.push(`font-size: ${size}`);
    if (ts.attrs.color) style.push(`color: ${ts.attrs.color}`);
    if (style.length) s = `<span style="${xmlEscape(style.join("; "))}">${s}</span>`;
  }
  return s;
}

function inline(nodes: JSONContent[] = [], bookSize: number): string {
  return nodes.map((n) => {
    if (n.type === "hardBreak") return "<br/>";
    if (n.type !== "text") return "";
    return wrap(xmlEscape(n.text ?? ""), (n.marks ?? []) as Mark[], bookSize);
  }).join("");
}

const alignAttr = (n: JSONContent) => {
  const a = n.attrs?.textAlign;
  return a && a !== "left" ? ` style="text-align: ${a}"` : "";
};

/**
 * Editor document → XHTML body content (the chapter's text). Headings move one level down, because the
 * chapter's own title is the `h1`; a scene break (`horizontalRule`) is a centered `* * *` paragraph.
 */
export function docToXhtml(doc: JSONContent | null, bookSize: number): string {
  const block = (n: JSONContent): string => {
    switch (n.type) {
      case "paragraph": {
        const body = inline(n.content, bookSize);
        return `<p${alignAttr(n)}>${body || "&#160;"}</p>`;
      }
      case "heading": {
        const level = Math.min(6, Number(n.attrs?.level ?? 1) + 1);
        return `<h${level}${alignAttr(n)}>${inline(n.content, bookSize)}</h${level}>`;
      }
      case "horizontalRule": return `<p class="scene">*&#8195;*&#8195;*</p>`;
      case "blockquote": return `<blockquote>${(n.content ?? []).map(block).join("")}</blockquote>`;
      case "bulletList": return `<ul>${(n.content ?? []).map(block).join("")}</ul>`;
      case "orderedList": return `<ol>${(n.content ?? []).map(block).join("")}</ol>`;
      case "listItem": return `<li>${(n.content ?? []).map(block).join("")}</li>`;
      default: return inline(n.content, bookSize);
    }
  };
  return (doc?.content ?? []).map(block).join("\n");
}
