import { Extension, textInputRule } from "@tiptap/core";

/**
 * Two hyphens in a row become the dialogue dash (—). Backspace right after undoes it.
 * A third hyphen at the start of a line ("—-") is still the usual scene separator.
 */
export const DialogueDash = Extension.create({
  name: "dialogueDash",
  addInputRules() {
    return [textInputRule({ find: /(?<!-)--$/, replace: "—" })];
  },
});
