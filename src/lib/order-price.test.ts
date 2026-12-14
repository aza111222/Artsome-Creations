import { describe, expect, it } from "vitest";
import { orderCost, orderPrice, orderQty, planTarget, sameFee, unitFromOrder } from "./order-price";

describe("standard order", () => {
  it("is 10 seconds or 1 item", () => {
    expect(orderQty("second")).toBe(10);
    expect(orderQty("each")).toBe(1);
    expect(orderQty("minute")).toBe(1);
  });

  it("adds the order fee once", () => {
    expect(orderPrice(5000, 17000, 10)).toBe(67000);
    // 30 seconds is not 3 × the 10 second order.
    expect(5000 * 30 + 17000).toBe(167000);
  });

  it("works the price per unit back from a typed order price, keeping the fee", () => {
    expect(unitFromOrder(70000, 17000, 10)).toBe(5300);
    expect(unitFromOrder(67000, 17000, 10)).toBe(5000);
    expect(unitFromOrder(5000, 0, 1)).toBe(5000);
    // Below the fee there is no valid unit price.
    expect(unitFromOrder(10000, 17000, 10)).toBeNull();
    expect(unitFromOrder(Number.NaN, 0, 1)).toBeNull();
  });

  it("costs units plus order hours, with revision time", () => {
    // 10 × 0.5 h + 2 h = 7 h, +10% = 7.7 h, at Rs 760.
    expect(orderCost({ unit: "second", hours: 0.5, orderHours: 2, bufferPct: null }, 760, 10)).toBe(5852);
    expect(orderCost({ unit: "each", hours: 0, orderHours: 0, bufferPct: null }, 760, 10)).toBeNull();
    expect(orderCost({ unit: "each", hours: 1, orderHours: 0, bufferPct: null }, null, 10)).toBeNull();
  });
});

describe("set all to target profit", () => {
  const base = { target: 35, lowest: 15, onlyRaise: true, setMinimum: false };
  const gif = { key: "gif", unit: "each" as const, low: 5000, min: 4500, fee: { price: 0, min: 0 }, cost: 3344 };

  it("raises a price below target to the next Rs 50", () => {
    const plan = planTarget([gif], base);
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0]).toMatchObject({ key: "gif", from: 5000, to: 5150, profitFrom: 33, profitTo: 35, unitLow: 5150, unitMin: 4500 });
  });

  it("leaves prices already at or above target alone when only raising", () => {
    const rich = { ...gif, key: "rich", cost: 1000 };
    const plan = planTarget([rich], base);
    expect(plan.changes).toHaveLength(0);
    expect(plan.same).toEqual(["rich"]);
  });

  it("lowers prices above target when asked", () => {
    const rich = { ...gif, key: "rich", cost: 1000 };
    const plan = planTarget([rich], { ...base, onlyRaise: false });
    expect(plan.changes[0]).toMatchObject({ to: 1550, unitLow: 1550 });
    // The minimum never ends above the new price.
    expect(plan.changes[0].unitMin).toBe(1550);
  });

  it("keeps the order fee and moves the price per second", () => {
    const frame = { key: "frame", unit: "second" as const, low: 5000, min: 3500, fee: { price: 17000, min: 12000 }, cost: 60000 };
    const plan = planTarget([frame], base);
    // 60000 / 0.65 = 92307.7 -> 92350; (92350 - 17000) / 10 = 7535.
    expect(plan.changes[0]).toMatchObject({ from: 67000, to: 92350, unitLow: 7535 });
  });

  it("moves the minimum to the lowest profit when asked", () => {
    const plan = planTarget([gif], { ...base, setMinimum: true });
    // 3344 / 0.85 = 3934.1 -> 3950.
    expect(plan.changes[0].unitMin).toBe(3950);
  });

  it("sets only the minimum when the price is left alone", () => {
    const plan = planTarget([gif], { ...base, setPrice: false, setMinimum: true });
    // 3344 / 0.85 = 3934.1 -> 3950; the price stays at 5000.
    expect(plan.changes[0]).toMatchObject({ unitLow: 5000, unitMin: 3950, from: 5000, to: 5000 });
    expect(plan.changes[0].min).toMatchObject({ from: 4500, to: 3950, profitTo: 15 });
  });

  it("sets only the price when the minimum is left alone", () => {
    const plan = planTarget([gif], { ...base, setMinimum: false });
    expect(plan.changes[0].min).toBeNull();
    expect(plan.changes[0].unitMin).toBe(4500);
  });

  it("changes nothing when both switches are off", () => {
    expect(planTarget([gif], { ...base, setPrice: false, setMinimum: false }).changes).toHaveLength(0);
  });

  it("skips services without a price or a cost", () => {
    const plan = planTarget(
      [
        { ...gif, key: "nocost", cost: null },
        { ...gif, key: "noprice", low: null },
      ],
      base,
    );
    expect(plan.changes).toHaveLength(0);
    expect(plan.same).toEqual(["nocost", "noprice"]);
  });

  it("brings the order fee down with the price when it is above the target", () => {
    // Rigged: Rs 1,000 a second + Rs 35,000 fee = Rs 45,000, cost Rs 18,392, target 30% -> Rs 26,300.
    const rigged = { key: "rigged", unit: "second" as const, low: 1000, min: 600, fee: { price: 35000, min: 30000 }, cost: 18392 };
    const plan = planTarget([rigged], { ...base, onlyRaise: false, target: 30 });
    expect(plan.changes).toHaveLength(1);
    const c = plan.changes[0];
    // Both parts come down by the same share (26,300 / 45,000 = 58.4%).
    expect(c).toMatchObject({ from: 45000, to: 26300, unitLow: 584, profitTo: 30 });
    expect(c.fee).toEqual({ from: { price: 35000, min: 30000 }, to: { price: 20460, min: 20460 } });
    // The minimum never ends above the price, per unit or in the fee.
    expect(c.unitMin).toBe(584);
    expect(orderPrice(c.unitLow, c.fee!.to.price, 10)).toBe(26300);
  });

  it("keeps the order fee when the price goes up", () => {
    const frame = { key: "frame", unit: "second" as const, low: 5000, min: 3500, fee: { price: 17000, min: 12000 }, cost: 60000 };
    expect(planTarget([frame], base).changes[0].fee).toBeNull();
  });

  it("compares fees", () => {
    expect(sameFee(null, null)).toBe(true);
    expect(sameFee({ price: 1, min: 1 }, null)).toBe(false);
    expect(sameFee({ price: 1, min: 1 }, { price: 1, min: 1 })).toBe(true);
    expect(sameFee({ price: 1, min: 1 }, { price: 2, min: 1 })).toBe(false);
  });
});
