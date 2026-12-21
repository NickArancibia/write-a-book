/** Automatic backups, as pure data: their names (the local date and time) and which ones are kept. */

/** The most recent ones, whatever the day… */
const KEEP_RECENT = 3;
/** …and the last one of each of the latest days there was any work */
const KEEP_DAYS = 10;

const two = (n: number) => String(n).padStart(2, "0");

/** "2026-01-31 18-05-00": sorting the names sorts the copies. */
export function backupName(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}-${two(date.getMinutes())}-${two(date.getSeconds())}`;
}

export function backupDate(name: string): Date | null {
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d)-(\d\d)-(\d\d)$/.exec(name);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  return new Date(y, mo - 1, d, h, mi, s);
}

/** Copies no longer needed. */
export function backupsToRemove(names: string[]): string[] {
  const newest = [...names].sort().reverse();
  const keep = new Set(newest.slice(0, KEEP_RECENT));
  const days = new Set<string>();
  for (const name of newest) {
    const day = name.slice(0, 10);
    if (days.has(day)) continue;
    if (days.size === KEEP_DAYS) break;
    days.add(day);
    keep.add(name);
  }
  return names.filter((n) => !keep.has(n));
}
