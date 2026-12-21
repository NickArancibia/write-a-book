/** Keys of the project-wide values stored in the `meta` table. */
export const MetaKey = {
  Title: "title",
  BookFormat: "bookFormat",
  Timeline: "timeline",
  Dictionary: "dictionary",
  /** Grammar suggestions not to show again */
  GrammarIgnored: "grammarIgnored",
  Writing: "writing",
  /** Which text was written today (see editor/freshText.ts) */
  FreshText: "freshText",
  /** "2" once all texts were converted to the editor format (see migrateContent in the store) */
  ContentVersion: "contentVersion",
} as const;
export type MetaKey = (typeof MetaKey)[keyof typeof MetaKey];
