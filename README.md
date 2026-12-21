<div align="center">

<img src="public/app-icon.svg" width="96" alt="">

# Write A Book

An app to plan and write novels.<br>
Free and offline, for Windows, Mac and Linux.

[Download](https://github.com/NickArancibia/write-a-book/releases/latest) · [Leer en español](README.es.md)

</div>

![Writing a chapter, with a comment left for later](docs/screenshots/en/writing.png)

I started making this app because my novel was scattered across dozens of notes. I wanted one place for all of it, where the pages looked
like a book's while I wrote, with nothing to set up and no account to create.

## What's in it

You write on pages with the size, margins and font the printed book will have, one chapter after another. To reread there's a view with
two pages side by side, like an open book. You can leave yourself comments and to-dos anywhere in the text, and find and replace across the
whole book.

The spellchecker works in Spanish (Latin American or from Spain) and English (US or UK), and it already knows your characters' names. You
can also turn on grammar suggestions from LanguageTool if you want (more on that below). And if a daily word goal helps you, the app keeps
count. Deleting something you wrote on another day doesn't take words off today.

For planning there are entries for characters, places, factions, events and items, and maps you can draw or generate, with cities, rivers
and roads linked to their entries. There's also a family tree with the relationships between characters, and a timeline with eras, where
each event shows who takes part and which chapters it appears in.

If you already have a book started in Word or Google Docs, you can bring it in and the app splits it into chapters. It can also bring in
your notes from Obsidian. When you're done, you can export to Word, PDF, EPUB or Markdown.

| | |
|---|---|
| ![Open book](docs/screenshots/en/reading.png) | ![Map](docs/screenshots/en/map.png) |
| ![Timeline](docs/screenshots/en/timeline.png) | ![Family tree](docs/screenshots/en/relations.png) |

The app is in English and Spanish, with light and dark modes. It has no AI features, and it won't have any.

## Install

Download the file for your system from the [latest release](https://github.com/NickArancibia/write-a-book/releases/latest):

| System | File |
|---|---|
| **Windows** 10 or 11 | the one ending in `-setup.exe` |
| **Mac** with an Apple chip (M1 or later) | `_aarch64.dmg` |
| **Mac** with an Intel chip | `_x64.dmg` |
| **Ubuntu, Debian, Linux Mint** | `.deb` |
| **Fedora** | `.rpm` |
| **Any other Linux** | `.AppImage` (allow it to run as a program in its properties) |

The app isn't signed. Signing costs money every year (Microsoft and Apple charge for the certificates), so the first time you open it your
system will warn you that it doesn't know it:

- **Windows**: "Windows protected your PC" → **More info** → **Run anyway**.
- **Mac**: a message says it can't be verified. Close it, go to **System Settings → Privacy & Security**, and next to the message about
  Write A Book choose **Open Anyway**.

## Your files and your privacy

Each project is a single `.wab` file on your computer, saved automatically as you write. To move it to another computer, copy that file.

The app keeps backups of each project too, one every time you open it and more while you work. You'll find them in **Backups**, on the
project's home page. They're on the same computer, though, so it's still a good idea to keep a copy of the file somewhere else now and then.

Everything works without internet. The only exception is the grammar check, which stays off until you turn it on. Then the text of the
chapter you're working on is sent to [LanguageTool](https://languagetool.org), a free service, to be checked. The app explains this before
you turn it on. Spelling is always checked on your own computer.

## Found a problem? Have an idea?

[Tell me here](https://github.com/NickArancibia/write-a-book/issues), in English or Spanish. You don't need to know anything about
programming. If you'd like to work on the code, [CONTRIBUTING.md](CONTRIBUTING.md) explains how to get it running. It's built with Tauri,
React, TypeScript and SQLite.

Some things I'd like to add later: maps from Azgaar's Fantasy Map Generator, and more languages for the spellchecker and the interface.

## License

Write A Book is free software under the [GPL-3.0](LICENSE). You can use it, study it, change it and share it, as long as what you share
stays free too. What you write with it is yours. The license covers the app, not your books. The fonts, dictionaries and libraries by other
people that it uses are listed in [THIRD-PARTY.md](THIRD-PARTY.md).
