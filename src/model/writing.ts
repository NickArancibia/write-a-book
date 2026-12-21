/**
 * Daily word goal. Counts the words *written* in chapters that day: deleting them subtracts, deleting text from
 * another day doesn't, and pasted text doesn't add (see `editor/freshText.ts`). Recorded per "writing day", which
 * doesn't end at midnight but at hour `dayEnd` (4 by default), so a session that starts at 23:00 and runs past 1:00
 * counts for the same day. Stored in the project's `writing` meta.
 */

export interface WritingDay {
  /** Words written that day */
  words: number;
  /** Goal in effect that day (0 = no goal) */
  goal: number;
}

export interface Writing {
  /** Words per day (0 = no goal) */
  goal: number;
  /** Hour (0–6) at which the writing day ends */
  dayEnd: number;
  /** By date "YYYY-MM-DD" */
  days: Record<string, WritingDay>;
}

export const DEFAULT_DAY_END = 4;
export const DAY_END_OPTIONS = [0, 1, 2, 3, 4, 5, 6];
export const EMPTY_WRITING: Writing = { goal: 0, dayEnd: DEFAULT_DAY_END, days: {} };

const clampHour = (h: unknown) => (typeof h === "number" && DAY_END_OPTIONS.includes(h) ? h : DEFAULT_DAY_END);
const clampCount = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

export function parseWriting(raw: string | null | undefined): Writing {
  if (!raw) return EMPTY_WRITING;
  try {
    const v = JSON.parse(raw) as Partial<Writing>;
    const days: Record<string, WritingDay> = {};
    for (const [k, d] of Object.entries(v.days ?? {})) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && d) days[k] = { words: clampCount(d.words), goal: clampCount(d.goal) };
    }
    return { goal: clampCount(v.goal), dayEnd: clampHour(v.dayEnd), days };
  } catch {
    return EMPTY_WRITING;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Writing-day date for a given moment (local time). */
export function writingDay(now: Date, dayEnd: number): string {
  const shifted = new Date(now);
  shifted.setHours(shifted.getHours() - dayEnd);
  return keyOf(shifted);
}

/** "YYYY-MM-DD" → local date (at noon, so DST changes can't shift it to another day). */
export function dateOf(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** Adds (or subtracts) days to a "YYYY-MM-DD" date. */
export function addDays(key: string, n: number): string {
  const d = dateOf(key);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}

/** Records words written on the given day (with the current goal), or deleted if negative. A day never goes below zero. */
export function addWords(w: Writing, day: string, words: number): Writing {
  const prev = w.days[day]?.words ?? 0;
  const next = Math.max(0, prev + words);
  if (next === prev) return w;
  return { ...w, days: { ...w.days, [day]: { words: next, goal: w.goal } } };
}

/** Changes the goal or the day-end hour. A new goal also applies to today. */
export function configure(w: Writing, patch: Partial<Pick<Writing, "goal" | "dayEnd">>, today: string): Writing {
  const next = { ...w, ...patch, goal: clampCount(patch.goal ?? w.goal), dayEnd: clampHour(patch.dayEnd ?? w.dayEnd) };
  if (patch.goal !== undefined && next.days[today]) next.days = { ...next.days, [today]: { ...next.days[today], goal: next.goal } };
  return next;
}

/** Was that day's goal met? (without a goal, writing anything is enough) */
const metGoal = (d: WritingDay | undefined) => !!d && (d.goal > 0 ? d.words >= d.goal : d.words > 0);

/**
 * Consecutive days meeting the goal. Today counts if already met; if not yet, the streak
 * stays alive from yesterday (it isn't broken until the day ends).
 */
export function streak(w: Writing, today: string): number {
  let day = metGoal(w.days[today]) ? today : addDays(today, -1);
  let n = 0;
  while (metGoal(w.days[day])) { n++; day = addDays(day, -1); }
  return n;
}

export interface WritingSummary {
  today: number;
  streak: number;
  /** Words in the last 7 days (including today) */
  week: number;
  /** The day with the most words */
  best: { day: string; words: number } | null;
}

export function summarize(w: Writing, today: string): WritingSummary {
  let week = 0;
  for (let i = 0; i < 7; i++) week += w.days[addDays(today, -i)]?.words ?? 0;
  let best: WritingSummary["best"] = null;
  for (const [day, d] of Object.entries(w.days)) if (d.words > 0 && (!best || d.words > best.words)) best = { day, words: d.words };
  return { today: w.days[today]?.words ?? 0, streak: streak(w, today), week, best };
}

/**
 * Weeks for the calendar: Monday-to-Sunday columns, the last one is the current week.
 * Days after today are null.
 */
export function calendarWeeks(today: string, weeks: number): (string | null)[][] {
  const weekday = (dateOf(today).getDay() + 6) % 7; // lunes = 0
  const start = addDays(today, -weekday - (weeks - 1) * 7);
  const out: (string | null)[][] = [];
  for (let c = 0; c < weeks; c++) {
    const col: (string | null)[] = [];
    for (let r = 0; r < 7; r++) {
      const day = addDays(start, c * 7 + r);
      col.push(day > today ? null : day);
    }
    out.push(col);
  }
  return out;
}

/** Intensity of a day in the calendar: 0 (nothing) … 4 (goal met). */
export function level(d: WritingDay | undefined, goal: number): number {
  if (!d || d.words <= 0) return 0;
  const target = d.goal || goal;
  if (!target) return d.words >= 1000 ? 4 : d.words >= 500 ? 3 : d.words >= 200 ? 2 : 1;
  const r = d.words / target;
  return r >= 1 ? 4 : r >= 0.6 ? 3 : r >= 0.3 ? 2 : 1;
}
