// Style snapshot of every preview view (dark + light): computed style and text of every element.
// Use it to check that a refactor doesn't change anything visible: take one before and one after, then diff.
// Needs the preview server (npx vite --port 1420 --strictPort) and no other headless Chrome on port 9400.
// Usage: node scripts/headless/style-snapshot.mjs <out.json> [scratch-dir]
//        node scripts/headless/style-snapshot.mjs --diff before.json after.json
import { launch, sleep } from "./lib.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
if (process.argv[2] === "--diff") {
  const a = JSON.parse(readFileSync(process.argv[3])), b = JSON.parse(readFileSync(process.argv[4]));
  let n = 0;
  for (const view of Object.keys(a)) {
    const A = a[view], B = b[view] ?? [];
    if (A.length !== B.length) console.log(`${view}: element count ${A.length} → ${B.length}`);
    const len = Math.min(A.length, B.length);
    let shown = 0;
    for (let i = 0; i < len; i++) {
      if (A[i].p !== B[i].p) { console.log(`${view}: structure differs at ${i}: ${A[i].p} vs ${B[i].p}`); n++; break; }
      const diffs = Object.keys(A[i].s).filter((k) => A[i].s[k] !== B[i].s[k]);
      if (A[i].t !== B[i].t) diffs.push(`text "${A[i].t}" → "${B[i].t}"`);
      if (diffs.length) { n++; if (shown++ < 8) console.log(`${view}: ${A[i].p}: ${diffs.map((k) => k.startsWith("text") ? k : `${k} ${A[i].s[k]} → ${B[i].s[k]}`).join("; ")}`); }
    }
  }
  console.log(n, "differences");
  process.exit(0);
}
const out = process.argv[2];
const scratch = process.argv[3] ?? tmpdir();
const views = ["overview", "entity", "event", "note", "pending", "import", "map", "book", "chapter", "relations", "timeline"];
const PROPS = ["display","position","top","left","width","height","margin","padding","border","border-radius","color","background-color","background-image","font-family","font-size","font-weight","font-style","line-height","letter-spacing","text-transform","text-align","text-indent","gap","grid-template-columns","flex","align-items","justify-content","opacity","box-shadow","cursor","overflow","white-space","z-index","transform","outline","visibility","fill","stroke","stroke-width","text-decoration-line","user-select"];
const result = {};
const port = 9400;
for (const mode of ["dark", "light"]) for (const view of views) {
  const b = await launch({ port: port, profile: `${scratch}/wab-snapshot-profile-${Date.now()}`, outDir: scratch, baseUrl: "http://localhost:1420", hash: `#preview&view=${view}&mode=${mode}` });
  await sleep(2500);
  for (let i = 0; i < 20 && (await b.js("document.querySelectorAll('body *').length")) < 50; i++) await sleep(500);
  result[`${view}-${mode}`] = await b.js(`(() => {
    const props = ${JSON.stringify(PROPS)};
    const els = [...document.querySelectorAll("body *")].filter((e) => !["SCRIPT","STYLE"].includes(e.tagName));
    const path = (e) => { const p = []; for (let x = e; x && x !== document.body; x = x.parentElement) p.unshift(x.tagName.toLowerCase() + (x.classList.length ? "." + [...x.classList].sort().join(".") : "")); return p.slice(-3).join(">"); };
    return els.map((e) => { const cs = getComputedStyle(e); const s = {}; for (const k of props) s[k] = cs.getPropertyValue(k); return { p: path(e), s, t: e.children.length ? "" : (e.textContent || "").trim().slice(0, 60) }; });
  })()`);
  if (b.errors.length) console.log(view, mode, "errors:", [...new Set(b.errors)].slice(0, 3));
  b.close();
  await sleep(300);
}
writeFileSync(out, JSON.stringify(result));
console.log("saved", Object.keys(result).length, "views");
