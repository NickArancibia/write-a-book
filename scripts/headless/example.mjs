// Example headless test against the preview (#preview, in-memory database).
// Requires a running Vite server:  npx vite --port 1420 --strictPort
// Usage:  node scripts/headless/example.mjs <output-folder> http://localhost:1420
import { launch, sleep } from "./lib.mjs";

const [, , outDir = ".", baseUrl = "http://localhost:1420"] = process.argv;
const b = await launch({ port: 9400, profile: `${outDir}/profile-${Date.now()}`, outDir, baseUrl, hash: "#preview&view=entity&mode=dark" });

console.log("entry title:", await b.js(`document.querySelector('.page-title')?.value`));
await b.js(`(() => { const pm = document.querySelector('.ProseMirror'); pm.focus(); const s = getSelection(); s.selectAllChildren(pm); s.collapseToEnd(); })()`);
await b.type(" test text");
await sleep(900); // the text is saved after a pause (300 ms + 400 ms)
console.log("in the database:", await b.dbq("SELECT COUNT(*) AS n FROM entities"));
await b.shot("example"); // → <output-folder>/example.png
console.log("console errors:", [...new Set(b.errors)]);
b.close();
