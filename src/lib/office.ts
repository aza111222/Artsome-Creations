// Shifts and the studio's open time. The office hours are never typed: they are the shifts added together.

import { clock } from "./order";

/** One shift: a named window the studio is open, with the break that one person takes inside it. */
export type Shift = { id: string; name: string; start: number; hours: number; break_hours: number; days: number };

/** A shift as clients see it: end may pass 24 (9 PM -> 6 AM = 30). */
export type Window = { name: string; start: number; end: number; hours: number; days?: number };

const pad = (n: number) => String(n).padStart(2, "0");
export const hm = (h: number) => `${pad(Math.floor(h))}:${pad(Math.round((h % 1) * 60))}`;

/** "9:00 AM – 6:00 PM", with "next day" after midnight. */
export function windowText(w: Window, nextDay: string): string {
  const a = clock(Math.floor(w.start));
  const b = clock(Math.floor(w.end));
  const mm = (h: number) => (h % 1 === 0 ? "00" : pad(Math.round((h % 1) * 60)));
  return `${a.hour}:${mm(w.start)} ${a.half} – ${b.hour}:${mm(w.end)} ${b.half}${w.end > 24 ? ` ${nextDay}` : ""}`;
}

/** All open windows in one line: "9:00 AM – 6:00 PM, 9:00 PM – 6:00 AM (next day)". */
export const windowsText = (list: Window[], nextDay: string) => list.map((w) => windowText(w, nextDay)).join(", ");

const DAY_MS = 86400000;

/** Is the studio open right now (Pakistan time), in any of the shifts? days: bit 0 = Sunday. */
export function atWorkWindows(list: Window[], now = new Date()): boolean {
  if (list.length === 0) return false;
  const pkt = new Date(now.getTime() + (5 * 60 + now.getTimezoneOffset()) * 60000);
  const minute = pkt.getHours() * 60 + pkt.getMinutes();
  // "day" here is the day the shift started; a shift past midnight also covers the next morning.
  const today = pkt.getDay();
  const yesterday = (today + 6) % 7;
  const start = (w: Window, day: number) => {
    const days = w.days ?? 127;
    return (days & (1 << day)) !== 0;
  };
  return list.some((w) => {
    const from = Math.round(w.start * 60);
    const to = Math.round(w.end * 60);
    if (to <= 1440) return start(w, today) && minute >= from && minute < to;
    return (start(w, yesterday) && minute < to - 1440) || (start(w, today) && minute >= from);
  });
}

/** Days a week the studio opens: any shift running that day. */
export function officeDays(shifts: Shift[]): number {
  let mask = 0;
  for (const s of shifts) mask |= s.days;
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => (mask & (1 << d)) !== 0).length;
}

/** Minutes a week the studio is open: overlapping shifts count once (same arithmetic as the database). */
export function officeMinutesWeek(shifts: Shift[]): number {
  const covered = new Set<number>();
  for (let d = 0; d < 7; d++) {
    for (const s of shifts) {
      if ((s.days & (1 << d)) === 0) continue;
      const from = Math.round(s.start * 60);
      const to = from + Math.round(s.hours * 60);
      for (let m = from; m < Math.min(to, 1440); m++) covered.add(d * 1440 + m);
      // Past midnight: the next morning is covered too.
      for (let m = 0; m < to - 1440; m++) covered.add(((d + 1) % 7) * 1440 + m);
    }
  }
  return covered.size;
}

/** One person's day: their own hours, or their shift's; minus their own break, or the shift's. */
export function memberDay(m: { shift_id: string | null; work_hours: number | null; work_break: number | null }, shifts: Shift[]) {
  const shift = m.shift_id ? shifts.find((s) => s.id === m.shift_id) : undefined;
  const hours = m.work_hours ?? shift?.hours ?? 8;
  const brk = m.work_break ?? shift?.break_hours ?? 0;
  return { hours, brk, work: Math.max(hours - brk, 0), shift };
}

/** Work days a week for one person: their shift's days, or their own days (Flexible). */
export function memberDays(m: { shift_id: string | null; days_per_week: number | null }, shifts: Shift[]): number {
  const shift = m.shift_id ? shifts.find((s) => s.id === m.shift_id) : undefined;
  if (shift) return [0, 1, 2, 3, 4, 5, 6].filter((d) => (shift.days & (1 << d)) !== 0).length;
  return m.days_per_week ?? 5;
}

/** Work hours a month for one person: (day − break) × days a week × 52 ÷ 12, one decimal. */
export function memberMonthHours(m: { shift_id: string | null; work_hours: number | null; work_break: number | null; days_per_week: number | null }, shifts: Shift[]): number {
  const day = memberDay(m, shifts);
  return Math.round(day.work * memberDays(m, shifts) * (52 / 12) * 10) / 10;
}
