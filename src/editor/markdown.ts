import type { JSONContent } from "@tiptap/core";

type Mark = NonNullable<JSONContent["marks"]>[number];

const escapeText = (s: string) => s.replace(/([\\*_`~[\]<>=])/g, "\\$1");

/** Text with its marks as Markdown (whatever Markdown can't express is lost, except pending marks). */
function inline(nodes: JSONContent[] = []): string {
  return nodes.map((n) => {
    if (n.type === "hardBreak") return "  \n";
    if (n.type !== "text") return "";
    let s = escapeText(n.text ?? "");
    const marks = (n.marks ?? []) as Mark[];
    const has = (t: string) => marks.find((m) => m.type === t);
    if (has("code")) s = "`" + (n.text ?? "") + "`";
    if (has("bold")) s = `**${s}**`;
    if (has("italic")) s = `*${s}*`;
    if (has("strike")) s = `~~${s}~~`;
    if (has("underline")) s = `<u>${s}</u>`;
    // Pending: ==text== (readable and easy to type by hand)
    if (has("pending")) s = `==${s}==`;
    return s;
  }).join("");
}

function block(n: JSONContent, indent = ""): string {
  switch (n.type) {
    case "paragraph": return indent + inline(n.content);
    case "heading": return `${"#".repeat(Number(n.attrs?.level ?? 1))} ${inline(n.content)}`;
    case "blockquote": return (n.content ?? []).map((c) => block(c)).join("\n\n").split("\n").map((l) => `> ${l}`).join("\n");
    case "horizontalRule": return "---";
    case "bulletList":
    case "orderedList":
      return (n.content ?? []).map((li, i) => {
        const bullet = n.type === "bulletList" ? "- " : `${i + 1}. `;
        const [first, ...rest] = (li.content ?? []).map((c) => block(c, indent + "   "));
        return `${indent}${bullet}${(first ?? "").trimStart()}${rest.length ? "\n" + rest.join("\n") : ""}`;
      }).join("\n");
    default: return inline(n.content);
  }
}

/** Editor document → Markdown. */
export function jsonToMarkdown(doc: JSONContent | null | undefined): string {
  if (!doc?.content) return "";
  return doc.content.map((n) => block(n)).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
