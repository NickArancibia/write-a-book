# Write A Book

Instructions for coding agents. Local desktop app to plan and write novels, for people who aren't technical. Read these before changing
anything:

@CONTRIBUTING.md
@docs/ARCHITECTURE.md

When a batch of work is done, keep the features described in `README.md` and `README.es.md`, and these documents, up to date. The README and
CONTRIBUTING are for people: write them plainly, in the author's voice and in prose, not as lists of rules.

## Conventions

- **The text is sacred**: nothing may lose or change what someone wrote without them asking for it.
- **Ease of use over power**: if something needs a manual, it's not ready. No jargon in visible texts ("vault", "parse", raw errors): details go to
  the console. Anything that uses the internet is off by default and says what it sends. No AI features.
- **Code in English**: names, comments, tests, commits and stored values. Visible texts in `src/i18n/`, in both languages, never loose in a
  component (outside React, `currentDict()`).
- **Constants instead of loose strings** for anything stored or repeated: an `as const` object with its type (`EntityType`, `RelationKind`…). No
  TypeScript `enum`.
- **Changing a stored value means a new migration**, with a test (see "Project files" in the architecture document). `node scripts/migrate-project.mjs
  <file.wab>` updates a file without opening the app (copy it first).
- **Store actions are the only way to change data.**
- One main component per file. Past ~400 lines, split it: panels into components, logic into hooks or pure functions. Never define a component inside
  another.
- **Look before writing**: shared helpers live in `src/lib/`, `src/hooks/`, `src/model/` (`ordering.ts`, `rowKeys.ts`) and `src/ui/`. If something
  repeats three times or encodes a rule of the domain, make it shared.
- Comments explain *why* (decisions, web view bugs, performance), not what the code already says.
- Tests go in `__tests__/` next to the module. Domain rules always have them.
- Interface: only the components and tokens in `src/ui/` (see `src/ui/DESIGN.md`), checked in light and dark mode. No native controls.
- No text from real manuscripts in tests, examples or screenshots.
- Browser preview: `#preview&view=entity|event|note|pending|overview|import|map|book|chapter|write|read|relations|timeline|export`. `scripts/headless/`
  drives a headless Chrome over it; `style-snapshot.mjs` compares computed styles before and after a refactor (there should be no differences);
  `screenshots.mjs` takes the README's.

## Releasing

1. Change the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
2. Push a tag: `git tag v1.2.3 && git push origin v1.2.3`.
3. The *Release* workflow builds the installers and leaves a **draft** release. Review it and publish it.
