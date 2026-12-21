import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { isTauri } from "../lib/platform";

/**
 * Asks where to save and writes the file. Returns the path (or file name, in the browser preview),
 * or null if the user cancelled. In the browser preview it's a regular download (and the bytes are kept in
 * `window.__wabLastExport` for headless tests).
 */
export async function saveFile(fileName: string, bytes: Uint8Array, filter: { name: string; extension: string }): Promise<string | null> {
  if (!isTauri) {
    (window as unknown as { __wabLastExport: { name: string; bytes: Uint8Array } }).__wabLastExport = { name: fileName, bytes };
    const url = URL.createObjectURL(new Blob([bytes as BlobPart]));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return fileName;
  }
  const path = await save({ defaultPath: fileName, filters: [{ name: filter.name, extensions: [filter.extension] }] });
  if (!path) return null;
  await invoke("write_export", bytes, { headers: { "x-path": encodeURIComponent(path) } });
  return path;
}
