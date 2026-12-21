# Contributing

Thanks for wanting to help! You can write in English or Spanish (*podés escribir en español*), whether it's a bug report, an idea or code.
If you're thinking of something big, open an issue first so we can talk it over before you spend time on it.

## Who it's for

I'm making this for writers who aren't into technology and shouldn't have to be. So when something can be done the simple way or the
powerful way, I'll usually pick the simple one. It has to work as soon as it's installed, offline, with no account or key, and it doesn't
send anything anywhere unless the person turns it on knowing what gets sent. There are no AI features and I don't plan to add any.

Above all, it can't lose or change what someone wrote. If your change touches the text or how it's saved, please be extra careful and add
tests.

## Running it

You'll need [Node.js](https://nodejs.org) 22 or later, [Rust](https://rustup.rs) and
[Tauri's prerequisites](https://tauri.app/start/prerequisites/) for your system. On Ubuntu or Debian that's:

```bash
sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev
```

Then:

```bash
npm install
npm run tauri dev     # opens the app and reloads it as you edit
npm run check         # types, tests and the Rust side; run it before sending a pull request
npm run tauri build   # makes the installer for your system
```

On Linux, `scripts/install-linux-launcher.sh` builds the app and adds it to your applications menu.

Most of the interface also works in a normal browser, which is quicker. With `npm run dev` running, `http://localhost:1420/#preview` opens
the app with a sample project in memory, where everything works but nothing is saved. You can add `&view=` with a screen name
(`write`, `map`, `timeline`…), `&mode=light` or `dark` and `&lang=en` or `es`. `#catalog` shows the design system. In `scripts/headless/`
there are a few scripts that drive a headless Chrome over that preview, if you want to test something without clicking around.

## The code

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how it fits together and why some things look odd at first. It's worth a read before
a big change.

Code, comments and commits are in English. Interface texts live in `src/i18n/`, in both languages. If you change something that gets saved
in a project file, it needs a migration with a test (the architecture doc explains how), because people's books live in those files. For
the interface, use the components and colors in `src/ui/` ([DESIGN.md](src/ui/DESIGN.md)) and check it in light and dark mode. And please
don't use text from real books in tests, examples or screenshots. Make something up.

## License

By contributing you agree that your work is published under the project's license, [GPL-3.0](LICENSE).
