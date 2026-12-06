import { describe, expect, it } from "vitest";
import { contractEnded, monthDays, monthHours, monthlyRs } from "./costs";

describe("kharcha arithmetic", () => {
  it("turns dollars and yearly costs into rupees a month", () => {
    expect(monthlyRs({ amount: 60000, currency: "PKR", every: "month" }, 280)).toBe(60000);
    expect(monthlyRs({ amount: 23, currency: "USD", every: "month" }, 280)).toBe(6440);
    expect(monthlyRs({ amount: 120, currency: "USD", every: "year" }, 280)).toBe(2800);
    expect(monthlyRs({ amount: 24000, currency: "PKR", every: "year" }, null)).toBe(2000);
    expect(monthlyRs({ amount: 23, currency: "USD", every: "month" }, null)).toBeNull();
  });

  it("counts shift minus break, days a week, over a month", () => {
    expect(monthHours(9, 1, 6)).toBe(208);
    expect(monthHours(5, 1, 5)).toBe(86.7);
    expect(monthHours(1, 1, 6)).toBe(0);
    expect(monthDays(6)).toBe(26);
    expect(monthDays(5)).toBe(21.7);
  });

  it("ends a contract the day after its last day", () => {
    expect(contractEnded("2026-12-06", "2026-12-06")).toBe(false);
    expect(contractEnded("2026-12-05", "2026-12-06")).toBe(true);
    expect(contractEnded(null, "2026-12-06")).toBe(false);
  });
});
