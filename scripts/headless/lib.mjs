// Minimal library to drive headless Chrome over CDP (tests of the #preview preview)
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function launch({ port, profile, outDir, baseUrl, hash, width = 1400, height = 860 }) {
  const chrome = spawn("google-chrome", ["--headless=new", "--disable-gpu", `--remote-debugging-port=${port}`, `--window-size=${width},${height}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  let ws;
  for (let i = 0; i < 40; i++) { try { const t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const p = t.find((x) => x.type === "page"); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch {} await sleep(250); }
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errors = [];
  ws.addEventListener("message", (m) => { const d = JSON.parse(m.data);
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.split("\n")[0]);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(String(d.params.args[0]?.value ?? d.params.args[0]?.description).split("\n")[0].slice(0, 200));
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (e) => { const r = await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) return "ERR " + (r.result.exceptionDetails.exception?.description ?? "").split("\n")[0]; return r.result?.result?.value; };
  const mouse = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra });
  const api = {
    send, js, errors, mouse,
    shot: async (n) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${outDir}/${n}.png`, Buffer.from(r.result.data, "base64")); },
    click: async (x, y) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); await sleep(150); },
    clickSel: async (sel) => { const p = await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`); if (!p) return false; await api.click(p.x, p.y); return true; },
    key: (k, code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, modifiers: mods }),
    type: (text) => send("Input.insertText", { text }),
    dbq: (q) => js(`window.__wabDevDb.select(${JSON.stringify(q)}).then(r => JSON.stringify(r))`),
    close: () => { ws.close(); chrome.kill(); },
  };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.navigate", { url: `${baseUrl}/${hash}` }); await sleep(3800);
  return api;
}
