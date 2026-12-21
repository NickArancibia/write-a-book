# Third-party components

Write A Book is under the [GPL-3.0](LICENSE). It includes the work of others, under their own licenses:

| What | Used for | License |
|---|---|---|
| [Spanish dictionaries (RLA-ES)](https://github.com/sbosio/rla-es), via `dictionary-es` and `dictionary-es-ar` | Spelling | GPL-3.0, LGPL-3.0 or MPL-1.1 |
| [English dictionaries (SCOWL)](http://wordlist.aspell.net), via `dictionary-en` and `dictionary-en-gb` | Spelling | MIT and BSD |
| [Cinzel](https://github.com/NDISCOVER/Cinzel), [EB Garamond](https://github.com/octaviopardo/EBGaramond12), [Inter](https://rsms.me/inter/), [Literata](https://github.com/googlefonts/literata), [Lora](https://github.com/cyrealtype/Lora-Cyrillic), [Newsreader](https://github.com/productiontype/Newsreader), [Source Serif 4](https://github.com/adobe-fonts/source-serif), [Courier Prime](https://quoteunquoteapps.com/courierprime/) | Interface and books | [SIL Open Font License 1.1](https://openfontlicense.org) |
| [Tauri](https://tauri.app), [React](https://react.dev), [TipTap](https://tiptap.dev), [ProseMirror](https://prosemirror.net), [zustand](https://github.com/pmndrs/zustand), [dnd kit](https://dndkit.com), [docx](https://docx.js.org), [pdf-lib](https://pdf-lib.js.org), [JSZip](https://stuk.github.io/jszip/), [nspell](https://github.com/wooorm/nspell), [marked](https://marked.js.org), [polygon-clipping](https://github.com/mfogel/polygon-clipping) and others | The app | MIT (Tauri: MIT or Apache-2.0) |
| [Lucide](https://lucide.dev), [d3-delaunay](https://github.com/d3/d3-delaunay), [polylabel](https://github.com/mapbox/polylabel) | Icons, map geometry | ISC |
| [SQLite](https://sqlite.org) | Project files | Public domain |

The complete list is in `package-lock.json` and `src-tauri/Cargo.lock`; each package's license text comes with it.

The optional grammar check uses the public service of [LanguageTool](https://languagetool.org).
