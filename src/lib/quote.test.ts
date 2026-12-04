import { describe, expect, it } from "vitest";
import type { ChatBrief } from "@/lib/chat";
import { checklist, deliveryDate, linesArg, linesFromBrief, needsApproval, parsePrice, parseQty, quoteError, smallerIdeas, tooSoon, type Preview } from "@/lib/quote";

const brief = { services: ["rigged_character", "animated_emotes", "gone"], length_seconds: 12, characters: 1, scenes: 3 } as unknown as ChatBrief;
const units = { rigged_character: "second", animated_emotes: "each" } as const;

const preview = (patch: Partial<Preview> = {}): Preview => ({
  lines: [
    { sort: 1, service: "rigged_character", qty: 12, price: 4, default: 4, final: 4 },
    { sort: 2, service: "animated_emotes", qty: 3, price: 12, default: 12, final: 12 },
    { sort: 3, service: "stream_overlay", qty: 1, price: 40, default: 40, final: 40 },
  ],
  default_total: 124,
  lines_total: 124,
  final_total: 124,
  discount: 0,
  discount_pct: 0,
  max_discount_pct: 15,
  over_max: false,
  below_min: [],
  rush_pct: 0,
  rush_amount: 0,
  client_total: 124,
  work_hours: 52,
  earliest: "2027-01-12",
  early: false,
  ...patch,
});

describe("quote", () => {
  it("builds lines from the brief and skips unknown services", () => {
    expect(linesFromBrief(brief, units)).toEqual([
      { service: "rigged_character", qty: 12, price: null },
      { service: "animated_emotes", qty: 3, price: null },
    ]);
    expect(linesArg([{ service: "gif", qty: 2, price: null }, { service: "gif", qty: 1, price: 9 }])).toEqual([
      { service: "gif", qty: 2 },
      { service: "gif", qty: 1, price: 9 },
    ]);
  });

  it("picks the delivery date", () => {
    const today = "2026-12-03";
    expect(deliveryDate("earliest", "2027-01-10", "2027-01-12", today)).toBe("2027-01-12");
    expect(deliveryDate("rush", "2027-01-10", "2027-01-12", today)).toBe("2027-01-10");
    expect(deliveryDate("ask", null, "2027-01-12", today)).toBe("2027-01-12");
    expect(deliveryDate("earliest", "2027-01-20", "2027-01-12", today)).toBe("2027-01-20");
    expect(deliveryDate("rush", "2026-11-01", "2027-01-12", today)).toBe("2027-01-12");
    expect(deliveryDate(null, "2027-01-10", "2027-01-12", today)).toBeNull();
    expect(deliveryDate(null, "2027-01-20", "2027-01-12", today)).toBe("2027-01-20");
    expect(tooSoon("2027-01-10", "2027-01-12")).toBe(true);
    expect(tooSoon("2027-01-12", "2027-01-12")).toBe(false);
  });

  it("suggests fewer units to fit the budget", () => {
    expect(smallerIdeas(preview(), 110)).toEqual([
      { index: 0, service: "rigged_character", from: 12, to: 8, total: 108 },
      { index: 1, service: "animated_emotes", from: 3, to: 1, total: 100 },
    ]);
    expect(smallerIdeas(preview(), 200)).toEqual([]);
    expect(smallerIdeas(preview(), null)).toEqual([]);
  });

  it("ticks the checklist", () => {
    const base = { briefConfirmed: true, preview: preview(), lines: [{ service: "gif", qty: 1, price: null }], reason: null, deadline: "2027-01-12" };
    expect(checklist(base)).toEqual({ brief: true, items: true, delivery: true });
    expect(checklist({ ...base, preview: preview({ discount: 14 }) }).items).toBe(false);
    expect(checklist({ ...base, preview: preview({ discount: 14 }), reason: "client_budget" }).items).toBe(true);
    expect(checklist({ ...base, preview: preview({ below_min: ["gif"] }) }).items).toBe(false);
    expect(checklist({ ...base, briefConfirmed: false })).toEqual({ brief: false, items: false, delivery: false });
    expect(needsApproval(preview({ early: true }))).toBe(true);
    expect(needsApproval(preview())).toBe(false);
  });

  it("reads numbers and errors", () => {
    expect(parseQty("9")).toBe(9);
    expect(parseQty("0")).toBeNull();
    expect(parseQty("2.5")).toBeNull();
    expect(parsePrice("3.50")).toBe(3.5);
    expect(parsePrice("3.505")).toBeNull();
    expect(quoteError({ message: "below_minimum" })).toBe("below_minimum");
    expect(quoteError({ code: "42501", message: "x" })).toBe("not_allowed");
    expect(quoteError({ message: "x" })).toBe("unknown");
  });
});
