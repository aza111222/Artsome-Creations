import { describe, expect, it } from "vitest";
import { atWork } from "./order";

// 2026-12-07 is a Monday. PKT = UTC+5.
const pkt = (iso: string) => new Date(`${iso}+05:00`);
const night = { start: 21, end: 6, days: 63 }; // Mon-Sat, 21:00 to 06:00

describe("atWork past midnight", () => {
  it("is open late evening", () => expect(atWork(night, pkt("2026-12-07T22:00:00"))).toBe(true));
  it("is open after midnight from the day before", () => expect(atWork(night, pkt("2026-12-08T03:00:00"))).toBe(true));
  it("is closed at midday", () => expect(atWork(night, pkt("2026-12-07T12:00:00"))).toBe(false));
  it("Sunday night shift is closed, Sunday early morning belongs to Saturday", () => {
    expect(atWork(night, pkt("2026-12-13T22:00:00"))).toBe(false);
    expect(atWork(night, pkt("2026-12-13T03:00:00"))).toBe(true);
  });
  it("daytime hours still work", () => {
    expect(atWork({ start: 10, end: 19, days: 63 }, pkt("2026-12-07T11:00:00"))).toBe(true);
    expect(atWork({ start: 10, end: 19, days: 63 }, pkt("2026-12-07T20:00:00"))).toBe(false);
  });
});

import { shiftEnd, shiftLength } from "./order";
import { toUsd } from "./service-form";

describe("shift from start and length", () => {
  it("wraps past midnight", () => expect(shiftEnd(21, 9)).toEqual({ end: 6, nextDay: true }));
  it("ends at midnight the same day", () => expect(shiftEnd(21, 3)).toEqual({ end: 24, nextDay: false }));
  it("reads the length back", () => {
    expect(shiftLength(21, 6)).toBe(9);
    expect(shiftLength(10, 19)).toBe(9);
    expect(shiftLength(0, 24)).toBe(24);
  });
});

describe("USD from PKR", () => {
  const costs = { perHour: 2000, usdRate: 276, markup: 20 };
  it("adds the % and rounds up to a dollar", () => expect(toUsd(1500, costs)).toBe(7));
  it("keeps an exact dollar", () => expect(toUsd(2300, { ...costs, usdRate: 276, markup: 20 })).toBe(10));
  it("is null when not set up", () => expect(toUsd(1500, { ...costs, markup: null })).toBeNull());
});

import { clock } from "./order";

describe("12-hour clock", () => {
  it("evening", () => expect(clock(21)).toEqual({ hour: 9, half: "PM" }));
  it("midnight both ways", () => {
    expect(clock(0)).toEqual({ hour: 12, half: "AM" });
    expect(clock(24)).toEqual({ hour: 12, half: "AM" });
  });
  it("noon and morning", () => {
    expect(clock(12)).toEqual({ hour: 12, half: "PM" });
    expect(clock(6)).toEqual({ hour: 6, half: "AM" });
  });
});
