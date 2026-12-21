// Takes the README's screenshots from the sample project, in both languages.
// Requires a running Vite server:  npx vite --port 1420 --strictPort
// Usage:  node scripts/headless/screenshots.mjs [http://localhost:1420]
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch, sleep } from "./lib.mjs";

const baseUrl = process.argv[2] ?? "http://localhost:1420";
const SHOTS = [
  { name: "writing", view: "chapter", mode: "light", before: async (b) => {
    await b.js(`document.querySelectorAll('.chapter-index__tabs button')[1].click()`);
    await b.js(`document.querySelector('.comment-list__item').click()`);
    await sleep(1500);
    await b.js(`document.querySelector('.flow').scrollTop -= 60`);
  } },
  { name: "reading", view: "read", mode: "dark", before: async (b) => {
    await b.js(`document.querySelectorAll('.chapter-index__row')[2].click()`);
    await sleep(800);
  } },
  { name: "map", view: "map", mode: "light" },
  { name: "relations", view: "relations", mode: "light" },
  { name: "timeline", view: "timeline", mode: "dark" },
];

for (const lang of ["en", "es"]) {
  const outDir = `docs/screenshots/${lang}`;
  mkdirSync(outDir, { recursive: true });
  for (const { name, view, mode, before } of SHOTS) {
    const b = await launch({
      port: 9400, profile: mkdtempSync(join(tmpdir(), "wab-shots-")), outDir, baseUrl, hash: `#preview&view=${view}&mode=${mode}&lang=${lang}`,
      width: 1366, height: 900,
    });
    await sleep(2500); // the spellchecker's dictionary
    await before?.(b);
    await sleep(500);
    await b.shot(name);
    if (b.errors.length) console.error(lang, name, [...new Set(b.errors)]);
    b.close();
    await sleep(800);
  }
}
