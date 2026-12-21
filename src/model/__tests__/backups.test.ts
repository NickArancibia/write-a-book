import { describe, expect, it } from "vitest";
import { backupDate, backupName, backupsToRemove } from "../backups";

describe("backups", () => {
  it("names are the local date, and can be read back", () => {
    const date = new Date(2026, 0, 5, 9, 7, 3);
    expect(backupName(date)).toBe("2026-01-05 09-07-03");
    expect(backupDate("2026-01-05 09-07-03")).toEqual(date);
    expect(backupDate("something else")).toBeNull();
  });

  it("keeps the three most recent and the last one of each of the latest ten days", () => {
    const days = Array.from({ length: 12 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")}`);
    const names = days.flatMap((d) => [`${d} 10-00-00`, `${d} 18-00-00`]).concat("2026-01-12 19-00-00", "2026-01-12 20-00-00");
    const removed = backupsToRemove(names);
    const kept = names.filter((n) => !removed.includes(n));
    expect(kept).toEqual([
      ...days.slice(2, 11).map((d) => `${d} 18-00-00`),
      "2026-01-12 18-00-00", "2026-01-12 19-00-00", "2026-01-12 20-00-00",
    ]);
    expect(backupsToRemove(["2026-01-01 10-00-00"])).toEqual([]);
  });
});
