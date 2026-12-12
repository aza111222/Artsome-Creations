import { describe, expect, it } from "vitest";
import {
  checkForm,
  emptyForm,
  formFrom,
  orderMath,
  profit,
  stepPrice,
  stepsBelowMin,
  toPayload,
  workStepSummary,
  type ServiceForm,
} from "./service-form";

/** Money as typed, the way the panel holds it. */
const money = (price: string, min: string, order = "", orderMin = "") => ({ price, min, order, orderMin });

const emotes: ServiceForm = {
  ...emptyForm(),
  name: "Animated emotes",
  usd: money("15", "12"),
  pkr: money("1500", "1200"),
  steps: [
    { qty: "5", pct: "10" },
    { qty: "10", pct: "15" },
  ],
  workSteps: [{ name: "Drawing", hours: "2", per: "unit" }],
};

/** Five 2D animation stages plus rigging and storyboard done once per order. */
const animation: ServiceForm = {
  ...emptyForm(),
  name: "Frame by frame animation",
  unit: "second",
  buffer: "10",
  usd: money("28", "20", "77", "55"),
  pkr: money("5000", "3500", "14000", "10000"),
  workSteps: [
    { name: "Rigging", hours: "3", per: "order" },
    { name: "Storyboard", hours: "5", per: "order" },
    { name: "Rough animate", hours: "1.6", per: "unit" },
    { name: "Inking", hours: "0.8", per: "unit" },
    { name: "Coloring", hours: "0.4", per: "unit" },
    { name: "Shading", hours: "0.4", per: "unit" },
    { name: "Editing", hours: "0.8", per: "unit" },
  ],
  addons: [
    { name: "Background", hours: "4", animPct: "0", usd: { price: "8000", min: "6000" }, pkr: { price: "8000", min: "6000" } },
  ],
};

describe("service form", () => {
  it("rounds step prices like the database", () => {
    expect(stepPrice(1500, 10)).toBe(1350);
    expect(stepPrice(15, 15)).toBe(12.75);
    expect(stepPrice(15, 12.5)).toBe(13.13);
  });

  it("accepts a good service", () => {
    expect(checkForm(emotes)).toEqual({});
    expect(checkForm(animation)).toEqual({});
  });

  it("needs a name and a USD price; PKR is both boxes or none", () => {
    expect(checkForm({ ...emotes, name: " " }).name).toBe(true);
    expect(checkForm({ ...emotes, usd: money("", "") }).usd).toBe(true);
    expect(checkForm({ ...emotes, pkr: money("", "") })).toEqual({});
    expect(checkForm({ ...emotes, pkr: money("1500", "") }).pkr).toBe(true);
    expect(checkForm({ ...emotes, usd: money("10", "12") }).usd).toBe(true);
  });

  it("checks the revision buffer and the per-order price", () => {
    expect(checkForm({ ...emotes, buffer: "150" }).buffer).toBe(true);
    expect(checkForm({ ...emotes, buffer: "" }).buffer).toBe(true);
    expect(checkForm({ ...emotes, usd: money("15", "12", "100", "") }).order).toBe(true);
    expect(checkForm({ ...emotes, usd: money("15", "12", "100", "200") }).order).toBe(true);
    expect(checkForm({ ...emotes, pkr: money("1500", "1200", "5000", "4000") })).toEqual({});
  });

  it("checks add-ons: name, hours, animation % and price with its minimum", () => {
    const addon = { name: "Scene", hours: "1.5", animPct: "0", usd: { price: "3000", min: "2200" }, pkr: { price: "", min: "" } };
    expect(checkForm({ ...emotes, addons: [addon] })).toEqual({});
    expect(checkForm({ ...emotes, addons: [{ ...addon, name: " " }] }).addon).toBe(true);
    expect(checkForm({ ...emotes, addons: [{ ...addon, hours: "0" }] }).addon).toBe(true);
    expect(checkForm({ ...emotes, addons: [{ ...addon, animPct: "501" }] }).addon).toBe(true);
    expect(checkForm({ ...emotes, addons: [{ ...addon, usd: { price: "", min: "" } }] }).addon).toBe(true);
    expect(checkForm({ ...emotes, addons: [{ ...addon, usd: { price: "100", min: "200" } }] }).addon).toBe(true);
    expect(checkForm({ ...emotes, addons: [{ ...addon, pkr: { price: "100", min: "" } }] }).addon).toBe(true);
  });

  it("checks steps: whole quantity from 2, no repeats, under 100%", () => {
    expect(checkForm({ ...emotes, steps: [{ qty: "1", pct: "5" }] }).step).toBe(true);
    expect(checkForm({ ...emotes, steps: [{ qty: "5", pct: "5" }, { qty: "5", pct: "6" }] }).step).toBe(true);
    expect(checkForm({ ...emotes, steps: [{ qty: "5", pct: "100" }] }).step).toBe(true);
  });

  it("marks a step that goes below a minimum", () => {
    const deep = { ...emotes, steps: [{ qty: "5", pct: "10" }, { qty: "20", pct: "25" }] };
    expect(stepsBelowMin(deep)).toEqual([1]);
    expect(checkForm(deep).stepBelowMin).toBe(true);
  });

  it("sends the shape save_service takes", () => {
    expect(toPayload({ ...emotes, pkr: money("", ""), steps: [{ qty: "10", pct: "15" }, { qty: "5", pct: "10" }] })).toEqual({
      key: null,
      name: "Animated emotes",
      name_ur: null,
      hint: null,
      unit: "each",
      hours: 2,
      fixed_order_hours: 0,
      buffer_pct: 10,
      active: true,
      usd: { price: 15, min: 12, order: null, order_min: null },
      pkr: null,
      steps: [
        { qty: 5, pct: 10 },
        { qty: 10, pct: 15 },
      ],
      work_steps: [{ task_id: null, name: "Drawing", hours: 2, per: "unit" }],
      addons: [],
      outputs: [],
    });
  });

  it("summarizes work steps into per-unit and per-order hours", () => {
    expect(workStepSummary(animation.workSteps)).toEqual({ perUnitHours: 4, fixedOrderHours: 8 });
    expect(toPayload(animation)).toMatchObject({
      hours: 4,
      fixed_order_hours: 8,
      buffer_pct: 10,
      usd: { price: 28, min: 20, order: 77, order_min: 55 },
      pkr: { price: 5000, min: 3500, order: 14000, order_min: 10000 },
      addons: [{ name: "Background", hours: 4, anim_pct: 0, usd: { price: 8000, min: 6000 }, pkr: { price: 8000, min: 6000 } }],
    });
  });

  it("needs at least one good work step", () => {
    expect(checkForm({ ...emotes, workSteps: [] }).workStep).toBe(true);
    expect(checkForm({ ...emotes, workSteps: [{ name: " ", hours: "1", per: "unit" }] }).workStep).toBe(true);
    expect(checkForm({ ...emotes, workSteps: [{ name: "Anim", hours: "0", per: "unit" }] }).workStep).toBe(true);
    expect(checkForm({ ...emotes, workSteps: [{ name: "Anim", hours: "1001", per: "unit" }] }).workStep).toBe(true);
  });

  it("puts the revision buffer on the cost of one unit and of one order", () => {
    const p = profit(animation, { perHour: 785, usdRate: 276, markup: null });
    expect(p.perUnitHours).toBe(4);
    expect(p.unitHours).toBe(4.4);
    expect(p.cost).toBe(3454);
    expect(p.orderHours).toBe(8.8);
    expect(p.orderCost).toBe(6908);
    expect(p.pkr).toEqual({ min: 3500, gain: 46, pct: 1 });
    expect(p.pkrOrder).toEqual({ min: 10000, gain: 3092, pct: 31 });
    expect(p.usd?.inRs).toBe(5520);
  });

  it("works out cost and profit at the minimum", () => {
    const p = profit(emotes, { perHour: 500, usdRate: 280, markup: null });
    expect(p.cost).toBe(1100);
    expect(p.pkr).toEqual({ min: 1200, gain: 100, pct: 8 });
    expect(p.usd).toEqual({ min: 12, inRs: 3360, gain: 2260, pct: 67 });
    expect(profit(emotes, { perHour: null, usdRate: null, markup: null }).cost).toBeNull();
  });

  it("works out a test order with add-ons and the animation multiplier", () => {
    // 10 seconds, one background (0%): the owner's own example.
    const base = {
      unitHours: 4,
      orderHours: 8,
      bufferPct: 10,
      unitPrice: 5000,
      unitMin: 3500,
      orderPrice: 14000,
      orderMin: 10000,
      perHour: 785,
      teamHoursPerDay: 8,
    };
    const plain = orderMath(base, 10, [{ hours: 4, animPct: 0, price: 8000, min: 6000, qty: 1 }]);
    expect(plain.rawHours).toBe(52);
    expect(plain.bufferHours).toBe(5.2);
    expect(plain.totalHours).toBe(57.2);
    expect(plain.clientPrice).toBe(72000);
    expect(plain.clientMin).toBe(51000);
    expect(plain.cost).toBe(44902);
    expect(plain.profitPrice).toBe(27098);
    expect(plain.profitMin).toBe(6098);
    expect(plain.days).toBe(8);

    // One extra character at 70% lifts the per-unit hours, price and minimum, not the per-order part.
    const withChar = orderMath(base, 10, [
      { hours: 4, animPct: 0, price: 8000, min: 6000, qty: 1 },
      { hours: 3, animPct: 70, price: 6000, min: 4500, qty: 1 },
    ]);
    expect(withChar.mul).toBe(1.7);
    expect(withChar.unitHours).toBe(68);
    expect(withChar.unitPrice).toBe(85000);
    expect(withChar.unitMin).toBe(59500);
    expect(withChar.orderPrice).toBe(14000);
    expect(withChar.clientPrice).toBe(85000 + 14000 + 8000 + 6000);
  });

  it("fills the form from a saved row; a service without steps starts with none", () => {
    const form = formFrom({ key: "gif", unit: "each", low: 15, high: 15, min: 12, pkr: null, label: "GIF", hours: 4, steps: [{ qty: 3, pct: 5 }] });
    expect(form).toMatchObject({ key: "gif", name: "GIF", hours: "4", pkr: money("", ""), steps: [{ qty: "3", pct: "5" }] });
    expect(form.workSteps).toEqual([]);
    expect(
      formFrom({ key: "gif", unit: "each", low: 15, high: 15, min: 12, label: "GIF", workSteps: [{ name: "Rig", hours: 2, per: "order" }] }).workSteps,
    ).toEqual([{ taskId: null, name: "Rig", hours: "2", per: "order" }]);
  });

  it("takes a linked step's name and hours from the Tasks library", () => {
    const task = { id: "t1", name: "Inking", nameUr: null, part: "character", basis: "second", hours: 0.8 } as const;
    const form = formFrom(
      { key: "x", unit: "second", low: 15, high: 15, min: 12, label: "X", workSteps: [{ taskId: "t1", name: "Old name", hours: 0.5, per: "unit" }] },
      [task],
    );
    expect(form.workSteps).toEqual([{ taskId: "t1", name: "Inking", hours: "0.8", per: "unit" }]);
  });
});
