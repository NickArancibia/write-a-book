# Architecture

What isn't obvious from reading a single file, and the reasons behind decisions that look odd at first. How to set up the
project is in [CONTRIBUTING.md](../CONTRIBUTING.md), the code conventions in [AGENTS.md](../AGENTS.md) and the design system in
[src/ui/DESIGN.md](../src/ui/DESIGN.md).

## Overview

- **Stack**: React 19 + TypeScript + Vite + zustand + TipTap v3 (ProseMirror) + dnd-kit + lucide, inside Tauri 2. Nearly all
  the logic is in the frontend. Rust only registers plugins (`sql`, `dialog`, `opener`) and has a few commands that need the
  file system: `scan_markdown` (Obsidian importer), `write_export` (exported books) and the files of the backups.
- **Local first**: no accounts, no keys, no telemetry. The only thing that uses the internet is the grammar check, off by
  default and explained before it's turned on.
- **The main target is WebKitGTK** (the web view on Linux), then WebView2 (Windows) and WKWebView (macOS). Several workarounds
  exist because of it; they say so in a comment.

| Folder | What's in it |
|---|---|
| `src/model/` | Pure domain: types, constants of what's stored, rules. No React, database or TipTap |
| `src/data/` | The `.wab` file: connection, migrations, SQL ↔ types (`repo.ts`), backups |
| `src/store/` | App state (zustand, one slice per topic) and autosave |
| `src/components/<topic>/` | Screens |
| `src/editor/` | The text editor and everything in it |
| `src/map/` | Maps: geometry, SVG canvas, panels |
| `src/export/`, `src/import/` | Exporting a book; bringing one in from Word |
| `src/hooks/`, `src/lib/` | Shared React hooks; generic utilities |
| `src/i18n/` | Interface texts (`es.ts` defines the shape, `en.ts` follows it) |
| `src/ui/`, `src/styles/` | Design system; app styles, one file per topic (their order in `index.css` matters) |
| `src/dev/` | Browser preview and design-system catalog (development only) |

## Data

### Project files

- A project is a single `.wab` file: a SQLite database. Schema and stored values are brought up to date on open by the
  migrations in `src/data/migrations.ts` (`PRAGMA user_version`). Project-wide values (JSON) live in the `meta` table, by `MetaKey`.
- **A new column, table or stored value means a new migration**: a list of SQL statements or an idempotent function. Never edit one
  that shipped. One-time *content* changes run in `openProject` (`src/store/project.ts`).
- **A new mark or node in the editor also needs a migration, even an empty one** (like v8, comments). A version of the app that
  doesn't know the mark would show that text as empty and overwrite it on the first keystroke. With the migration,
  `storedVersion` throws `NewerFileError` in older versions and the file is left alone.

### Saving

- The store queues writes (`schedule`, 400 ms) and `flush()` runs them (`src/store/saveQueue.ts`).
- Text editors deliver their content after a 300 ms pause or on blur. `pendingEdits.ts` keeps their "save now" callbacks (called by
  `flush()` before closing) and which ones have undelivered changes, for the save indicator.
- **Never serialize a document, or touch the store, on every keystroke**: it redraws the sidebar, entry or map and typing feels
  it. Every text field that ends up in the store uses `DraftInput`, `DraftTextArea` or `useDraft`. These and `RichText` deliver on
  unmount, so they must be remounted with `key` when their owner changes.
- `RichText` is wrapped in `memo` and ignores `onChange` (it must only depend on the owner's id). The sidebar uses selectors that ignore
  what it doesn't show (`keepUnlessShown`): if it starts showing something new, add it to that comparison.

### Backups

`src/data/backups.ts` (when), `src/model/backups.ts` (names, which ones are kept), `src-tauri/src/backup.rs` (files).

- One is made in `openDatabase`, before migrating, and then every 30 minutes of work from `flush`. SQLite makes the copy (`VACUUM INTO`):
  copying a file in use could catch it mid-write. If it's identical to the last one it's discarded.
- They go to the app's data folder, one folder per project path. `folder_name` must not change, or existing copies are lost from sight.
- A backup never fails outwards: without a copy the project still opens. Getting one back writes a separate file and opens it.

### Entries, documents and relations

- **Entries** (`entities`): types and fields in `src/model/entities.ts`. They nest by `parentId`; deleting one deletes what's inside.
- **Documents**: `note`, `book`, `chapter`. Scenes are not documents: writers separate them with `***`.
- **Free pages** (a dedication, "Part I"…) are chapters with `chapterType: free_page`, on purpose: they move, duplicate, delete and open
  the same way. They have no heading, number, status or summary, but take up pages. Only they can hide their page number
  (`showsPageNumbers`), and `chapterNumbers` skips them. They aren't on the book page's list, which is only for chapters.
- **Relations** share one table, with every kind in `RelationKind`: character → place, character ↔ character (`src/model/kinship.ts`: the
  interface shows the *role* of the other person seen from the current entry), event → participants (`participant`) and
  event → chapters (`appears_in`), and places in several territories (`also_in`; the first territory is `parentId`).
- **Sidebar folders**: a single level, per group (`FolderScope`), only for top-level items. Not to be confused with "Groups and families" entries.

## The editor

`RichText.tsx` is the only editor component: `field` (a form box), `page` (a note) or `manuscript` (a chapter, in pages). All of them
share one schema (`schemaExtensions`); `manuscript` adds pagination, grammar and comments.

### Pages

- `paginate.ts` decides the breaks by measuring the DOM; `pagination.ts` turns them into `.page-gap` decorations. The sheets are drawn
  behind the text. While measuring, the gaps are hidden with `.is-measuring`, and a change is dispatched only if a break moved.
- WebKitGTK fills the space between selected content, across page gaps, and CSS can't prevent it. On pages the native selection is
  transparent and `selectionLayer.ts` draws one rectangle per line.
- Scale: 18 px = 11 pt (`pageGeometry`).
- `chapterLayout.ts` lays out a chapter off-screen with the same algorithm. Page counts, the reading view and the PDF all use it, so **lines
  must break the same with and without an editor**: `.rich--manuscript` repeats rules TipTap only applies to open editors, the `lang`
  attribute must match (hyphenation), and marks such as comments may only use backgrounds and shadows.

### The whole book

- `ManuscriptView.tsx` is the only screen to write chapters. Choosing a chapter anywhere is `select({ kind: "doc", id })`, which `screenFor` turns
  into this screen. Every `select` is a new object, so a new jump. The chapter on screen while scrolling is `openChapter`, apart from the selection.
- **Writing** (`ManuscriptFlow.tsx`): one `RichText` per chapter, mounted only near the screen; the rest are blank sheets of the same height.
  Ctrl+F mounts them all little by little. If a chapter above changes height the scroll is corrected by hand (WebKitGTK has no
  scroll anchoring).
- **Reading** (`ReadingView.tsx`): two pages that fill the screen, with adjustable letter size. They aren't the book's pages, so places are
  translated by character offset (`ChapterLayout.starts`, `pageAt`).
- The scrolling area is found with `scrollerOf` (`lib/scroll.ts`).

### Reminders: pending items and comments

- Both are marks with an id (`markedText.ts` has what they share). A comment carries its own text, so it moves, copies and undoes with the passage
  without any table. Comments can overlap and exist only in chapters.
- `withoutReminders` takes both out of the reading view, the page counts and exports.
- `goTo` with a `markId` opens the text and goes to the mark.

### Find and replace

`FindBar.tsx`, `search.ts`, `replace.ts`. A plain search ignores case and accents. With the replace row open its options apply, and by default it's careful:
whole words, different accents ("Ana" doesn't touch "mañana"). To change text from code use `replaceText`: `tr.insertText` drops the pending
items and comments that end there.

A book has tens of thousands of matches for a single letter, so typing in the search has to stay cheap: it searches when the typing pauses, the
text prepared for comparing is kept per paragraph (`foldBlock`), only the texts near the screen have their matches drawn, and
`ManuscriptFlow` stops bringing in chapters while keys are being pressed.

### Spelling, grammar and language

- **Language of the text** (`src/model/language.ts`, stored in `bookFormat.language`) belongs to the project and isn't the interface's. It picks the
  dictionary, LanguageTool's code, the `lang` of the pages and "Chapter"/"Capítulo" in exported books (`dictFor`).
- **Spelling**: nspell with LibreOffice's dictionaries in a Web Worker. Known words are the names of the entries plus the project's dictionary. The
  word being typed isn't marked.
- **Grammar**: LanguageTool's public API, without a key. Its limits (20 requests and 75 KB a minute) are why only the chapter with the cursor is
  checked, by paragraph, cached, one request at a time. Spelling, punctuation, capitals and style are left out: they're often on purpose in a novel.
- **To add a language**: a value in `TextLanguage`, a `dictionary-*` package in `spell.worker.ts`, its code in `grammarClient.ts` and its name in
  `src/i18n/`. `baseLanguage` assumes Spanish or English: what exported books say would need a dictionary of texts too.

### Daily goal

`src/model/writing.ts` (days, goal, streak) and `src/editor/freshText.ts` (what's from today). It counts **the words written today that are still
there**, not how the book grows: deleting text from today subtracts, deleting older text doesn't, so it never goes below zero.

- `trackFresh` follows every change in a chapter and keeps the ranges written today. They aren't a mark, so the manuscript keeps no trace of them.
  They're saved in meta `freshText`, to survive closing the app; if the size of the text doesn't match, they're discarded and nothing is subtracted.
- Pasted, dropped and replaced text doesn't count, unless it was deleted today and comes back (undo, cut and paste): then it's as it was.
- Only words written whole count: fixing a letter of an old one doesn't.
- The day ends at 4 a.m. by default, so writing past midnight counts for the day before.

## Maps

`src/map/`. `MapView.tsx` coordinates; the logic is in hooks (`useMapHistory`, `useMapLayers`, `useMapShortcuts`) and `geometry.ts`.

- Every region is a Place entry (area, point or line), **except free texts**: regions with `shape: "text"` and `entityId: ""`. Careful with code that
  assumes a region has a place. A place can exist without being on the map.
- Cursors are set by the canvas according to the tool; regions don't set their own.

## Timeline

`src/model/timeline.ts`. Events are entries; their order and the eras are in meta `timeline`. An era is a separator: an event belongs to the last era above
it. Events missing from the list are added at the end (`normalizeTimeline`).

## Exporting and importing

- `collectBook` builds an `ExportBook`, and each format has its own generator, loaded only when used.
- **PDF**: lays out each chapter off-screen and draws each word where the browser put it, **with the same font files it embeds** (static WOFF from
  `@fontsource/*`). Variable fonts adjust their design to the size and words overlapped; WOFF2 breaks pdf-lib's subsetting.
- **Word**: page size, margins and embedded fonts (WOFF → TTF). Each change between visible and hidden page numbers opens a new section.
- **From Word** (`src/import/`): `docx.ts` reads paragraphs (styles are recognized by name, the same in every language of Word) and `bookSections.ts`
  splits them into chapters. Fonts, sizes and colors are left out on purpose; footnotes and images are counted, to warn about them.
