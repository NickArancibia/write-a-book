import { describe, expect, it } from "vitest";
import {
  EMPTY_WRITING, addDays, addWords, calendarWeeks, configure, level, parseWriting, streak, summarize, writingDay, type Writing,
} from "../writing";

const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min);

describe("writingDay", () => {
  it("the day ends at the cutoff hour, not at midnight", () => {
    expect(writingDay(at(2026, 3, 10, 23, 30), 4)).toBe("2026-03-10");
    expect(writingDay(at(2026, 3, 11, 1, 15), 4)).toBe("2026-03-10");
    expect(writingDay(at(2026, 3, 11, 3, 59), 4)).toBe("2026-03-10");
    expect(writingDay(at(2026, 3, 11, 4, 0), 4)).toBe("2026-03-11");
  });
  it("with a midnight cutoff it's the usual date", () => {
    expect(writingDay(at(2026, 3, 11, 0, 5), 0)).toBe("2026-03-11");
  });
  it("crosses months and years", () => {
    expect(writingDay(at(2027, 1, 1, 2, 0), 4)).toBe("2026-12-31");
  });
});

describe("addDays", () => {
  it("adds and subtracts days", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("goal and streak", () => {
  const w = (days: Record<string, number>, goal = 500): Writing => ({
    goal, dayEnd: 4, days: Object.fromEntries(Object.entries(days).map(([k, n]) => [k, { words: n, goal }])),
  });

  it("records with the current goal", () => {
    const next = addWords({ ...EMPTY_WRITING, goal: 300 }, "2026-03-10", 120);
    expect(addWords(next, "2026-03-10", 30).days["2026-03-10"]).toEqual({ words: 150, goal: 300 });
  });

  it("deleted words subtract, never below zero", () => {
    const next = addWords({ ...EMPTY_WRITING, goal: 300 }, "2026-03-10", 120);
    expect(addWords(next, "2026-03-10", -20).days["2026-03-10"].words).toBe(100);
    expect(addWords(next, "2026-03-10", -500).days["2026-03-10"].words).toBe(0);
    expect(addWords(next, "2026-03-11", -5)).toBe(next);
  });

  it("the streak stays alive if today's goal isn't met yet", () => {
    const data = w({ "2026-03-08": 600, "2026-03-09": 510, "2026-03-10": 100 });
    expect(streak(data, "2026-03-10")).toBe(2);
    expect(streak(w({ ...Object.fromEntries(Object.entries(data.days).map(([k, d]) => [k, d.words])), "2026-03-10": 700 }), "2026-03-10")).toBe(3);
  });

  it("a missed day breaks the streak", () => {
    expect(streak(w({ "2026-03-07": 900, "2026-03-08": 200, "2026-03-09": 600 }), "2026-03-10")).toBe(1);
  });

  it("each day is judged by the goal it had", () => {
    const data: Writing = { goal: 1000, dayEnd: 4, days: { "2026-03-09": { words: 400, goal: 300 } } };
    expect(streak(data, "2026-03-10")).toBe(1);
  });

  it("changing the goal updates today's", () => {
    const data = configure(w({ "2026-03-10": 100 }), { goal: 50 }, "2026-03-10");
    expect(data.days["2026-03-10"].goal).toBe(50);
    expect(streak(data, "2026-03-10")).toBe(1);
  });

  it("summary", () => {
    const s = summarize(w({ "2026-03-01": 2000, "2026-03-09": 300, "2026-03-10": 200 }), "2026-03-10");
    expect(s).toEqual({ today: 200, streak: 0, week: 500, best: { day: "2026-03-01", words: 2000 } });
  });

  it("calendar levels", () => {
    expect(level(undefined, 500)).toBe(0);
    expect(level({ words: 100, goal: 500 }, 500)).toBe(1);
    expect(level({ words: 500, goal: 500 }, 500)).toBe(4);
  });
});

describe("calendarWeeks", () => {
  it("ends on the current week, Monday to Sunday", () => {
    const weeks = calendarWeeks("2026-03-11", 2); // Wednesday
    expect(weeks[0][0]).toBe("2026-03-02"); // Monday of the previous week
    expect(weeks[1][2]).toBe("2026-03-11");
    expect(weeks[1][3]).toBeNull();
  });
});

describe("parseWriting", () => {
  it("tolerates garbage", () => {
    expect(parseWriting("no es json")).toEqual(EMPTY_WRITING);
    expect(parseWriting(JSON.stringify({ goal: -3, dayEnd: 9, days: { x: { words: 3 }, "2026-01-02": { words: 7.6 } } })))
      .toEqual({ goal: 0, dayEnd: 4, days: { "2026-01-02": { words: 8, goal: 0 } } });
  });
});
