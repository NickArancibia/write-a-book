import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import type { Extensions } from "@tiptap/core";
import { Pending } from "./pending";
import { CommentMark } from "./comments";
import { FindHighlight } from "./search";
import { DialogueDash } from "./dialogueDash";
import { Spellcheck } from "./spellcheck";

/** Extensions that define the document schema (also used to convert HTML → JSON). */
export const schemaExtensions: Extensions = [
  StarterKit.configure({ link: false, codeBlock: false, heading: { levels: [1, 2, 3] } }),
  // Font, size, color and line height per text run
  TextStyleKit.configure({ backgroundColor: false }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Highlight.configure({ multicolor: true }),
  Pending,
  CommentMark,
];

export function editorExtensions(placeholder?: string): Extensions {
  return [...schemaExtensions, FindHighlight, DialogueDash, Spellcheck, Placeholder.configure({ placeholder: placeholder ?? "" })];
}
