import { describe, expect, it } from "vitest";
import { badFields, changedRates, checkDraft, parseMoney, rateError, type RateRow } from "./rates";

const gif: RateRow = { key: "gif", unit: "each", low: 15, high: 30, min: 12 };

describe("rates", () => {
  it("reads plain money only", () => {
    expect(parseMoney(" 12.5 ")).toBe(12.5);
    expect(parseMoney("12.555")).toBeNull();
    expect(parseMoney("-1")).toBeNull();
    expect(parseMoney("")).toBeNull();
  });

  it("checks minimum ≤ low ≤ high", () => {
    expect(checkDraft({ low: "15", high: "30", min: "12" })).toBeNull();
    expect(checkDraft({ low: "15", high: "30", min: "16" })).toBe("order");
    expect(checkDraft({ low: "31", high: "30", min: "1" })).toBe("order");
    expect(checkDraft({ low: "1", high: "100001", min: "1" })).toBe("tooBig");
    expect(checkDraft({ low: "x", high: "30", min: "1" })).toBe("number");
  });

  it("marks the boxes that are wrong", () => {
    expect(badFields({ low: "15", high: "30", min: "16" })).toEqual(["min"]);
    expect(badFields({ low: "31", high: "30", min: "1" })).toEqual(["low", "high"]);
    expect(badFields({ low: "x", high: "30", min: "" })).toEqual(["low", "min"]);
  });

  it("sends only changed rows, and nothing when one is wrong", () => {
    const emotes: RateRow = { key: "static_emotes", unit: "each", low: 6, high: 12, min: 4.8 };
    const same = { gif: { low: "15", high: "30.00", min: "12" }, static_emotes: { low: "6", high: "14", min: "4.8" } };
    expect(changedRates([gif, emotes], same)).toEqual([{ key: "static_emotes", low: 6, high: 14, min: 4.8 }]);
    expect(changedRates([gif, emotes], { ...same, gif: { low: "15", high: "30", min: "99" } })).toBeNull();
  });

  it("names database errors", () => {
    expect(rateError({ message: "not_allowed" })).toBe("not_allowed");
    expect(rateError({ message: "boom" })).toBe("unknown");
  });
});
