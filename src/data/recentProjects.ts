import { StorageKey, readSetting, writeSetting } from "../lib/settings";

export interface RecentProject {
  path: string;
  title: string;
  openedAt: string;
}

export const PROJECT_EXT = "wab";

export function getRecent(): RecentProject[] {
  try {
    return JSON.parse(readSetting(StorageKey.RecentProjects) ?? "[]");
  } catch {
    return [];
  }
}

export function pushRecent(p: RecentProject) {
  const list = [p, ...getRecent().filter((r) => r.path !== p.path)].slice(0, 10);
  writeSetting(StorageKey.RecentProjects, JSON.stringify(list));
}

export function forgetRecent(path: string) {
  writeSetting(StorageKey.RecentProjects, JSON.stringify(getRecent().filter((r) => r.path !== path)));
}

export function titleFromPath(path: string): string {
  const base = path.split(/[\\/]/).pop() ?? path;
  return base.replace(/\.wab$/i, "");
}
