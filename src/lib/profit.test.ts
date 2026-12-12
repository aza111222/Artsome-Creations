import { describe, expect, it } from "vitest";
import { profitLevel, profitPct, suggestPrice, withRevisions } from "./profit";

describe("profit", () => {
  it("profit is a share of the price", () => {
    expect(profitPct(5000, 3093)).toBe(38);
    expect(profitPct(4100, 3093)).toBe(25);
    expect(profitPct(9400, 8000)).toBe(15);
    expect(profitPct(800, 1000)).toBe(-25);
    expect(profitPct(0, 100)).toBe(0);
  });
  it("levels", () => {
    expect(profitLevel(38)).toBe("good");
    expect(profitLevel(22)).toBe("mid");
    expect(profitLevel(6)).toBe("bad");
    expect(profitLevel(-18)).toBe("bad");
  });
  it("suggested price rounds up to the next 100", () => {
    expect(suggestPrice(3093, 35)).toBe(4800);
    expect(suggestPrice(10868, 35)).toBe(16800);
    expect(suggestPrice(6500, 35)).toBe(10000);
    expect(suggestPrice(0, 35)).toBeNull();
    expect(suggestPrice(100, 100)).toBeNull();
  });
  it("revisions add time", () => {
    expect(withRevisions(3.7, 10)).toBe(4.07);
    expect(withRevisions(13, 10)).toBe(14.3);
    expect(withRevisions(5, 0)).toBe(5);
  });
});
