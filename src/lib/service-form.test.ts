import { describe, expect, it } from "vitest";
import {
  checkForm,
  emptyForm,
  exampleCalc,
  exampleJob,
  exampleUnits,
  formFrom,
  profit,
  stepPrice,
  stepsBelowMin,
  toPayload,
  workStepSummary,
  type ServiceForm,
} from "./service-form";

const emotes: ServiceForm = {
  ...emptyForm(),
  name: "Animated emotes",
  usd: { price: "15", min: "12" },
  pkr: { price: "1500", min: "1200" },
  steps: [
    { qty: "5", pct: "10" },
    { qty: "10", pct: "15" },
  ],
  workSteps: [{ name: "Drawing", hours: "2", per: "unit" }],
};

/** Five 2D animation stages plus one rigging step that is done once per order. */
const animation: ServiceForm = {
  ...emptyForm(),
  name: "Frame by frame animation",
  unit: "second",
  usd: { price: "28", min: "20" },
  pkr: { price: "5000", min: "3500" },
  workSteps: [
    { name: "Rigging", hours: "5", per: "order" },
    { name: "Rough animate", hours: "1.6", per: "unit" },
    { name: "Inking", hours: "1.2", per: "unit" },
    { name: "Coloring", hours: "0.6", per: "unit" },
    { name: "Shading", hours: "0.8", per: "unit" },
    { name: "Editing", hours: "0.8", per: "unit" },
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
    expect(checkForm({ ...emotes, usd: { price: "", min: "" } }).usd).toBe(true);
    expect(checkForm({ ...emotes, pkr: { price: "", min: "" } })).toEqual({});
    expect(checkForm({ ...emotes, pkr: { price: "1500", min: "" } }).pkr).toBe(true);
    expect(checkForm({ ...emotes, usd: { price: "10", min: "12" } }).usd).toBe(true);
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
    expect(toPayload({ ...emotes, pkr: { price: "", min: "" }, steps: [{ qty: "10", pct: "15" }, { qty: "5", pct: "10" }] })).toEqual({
      key: null,
      name: "Animated emotes",
      name_ur: null,
      hint: null,
      unit: "each",
      hours: 2,
      fixed_order_hours: 0,
      active: true,
      usd: { price: 15, min: 12 },
      pkr: null,
      steps: [
        { qty: 5, pct: 10 },
        { qty: 10, pct: 15 },
      ],
      work_steps: [{ name: "Drawing", hours: 2, per: "unit" }],
      outputs: [],
    });
  });

  it("summarizes work steps into per-unit and per-order hours", () => {
    expect(checkForm(animation)).toEqual({});
    expect(workStepSummary(animation.workSteps)).toEqual({ perUnitHours: 5, fixedOrderHours: 5 });
    expect(toPayload(animation)).toMatchObject({
      hours: 5,
      fixed_order_hours: 5,
      work_steps: [
        { name: "Rigging", hours: 5, per: "order" },
        { name: "Rough animate", hours: 1.6, per: "unit" },
        { name: "Inking", hours: 1.2, per: "unit" },
        { name: "Coloring", hours: 0.6, per: "unit" },
        { name: "Shading", hours: 0.8, per: "unit" },
        { name: "Editing", hours: 0.8, per: "unit" },
      ],
    });
    const p = profit(animation, { perHour: 500, usdRate: 280, markup: null });
    expect(p.perUnitHours).toBe(5);
    expect(p.cost).toBe(2500);
    expect(p.fixedOrderHours).toBe(5);
    expect(p.fixedOrderCost).toBe(2500);
  });

  it("needs at least one good work step", () => {
    expect(checkForm({ ...emotes, workSteps: [] }).workStep).toBe(true);
    expect(checkForm({ ...emotes, workSteps: [{ name: " ", hours: "1", per: "unit" }] }).workStep).toBe(true);
    expect(checkForm({ ...emotes, workSteps: [{ name: "Anim", hours: "0", per: "unit" }] }).workStep).toBe(true);
    expect(checkForm({ ...emotes, workSteps: [{ name: "Anim", hours: "1001", per: "unit" }] }).workStep).toBe(true);
  });

  it("puts an example job on the same units the brief uses", () => {
    expect(exampleUnits("second", { seconds: "10", characters: "2", pieces: "5" })).toBe(20);
    expect(exampleUnits("each", { seconds: "10", characters: "2", pieces: "5" })).toBe(5);
    expect(exampleUnits("minute", { seconds: "90", characters: "2", pieces: "5" })).toBe(2);
    expect(exampleUnits("second", { seconds: "", characters: "", pieces: "" })).toBe(1);
  });

  it("works out the hours and money of the example job, per-order hours included", () => {
    const ex = exampleCalc(animation, { perHour: 2000, usdRate: 276, markup: null }, { seconds: "10", characters: "2", pieces: "5" });
    expect(ex).toMatchObject({
      qty: 20,
      perUnitHours: 5,
      unitHours: 100,
      fixedOrderHours: 5,
      totalHours: 105,
      cost: 210000,
      pkrTotal: 100000,
      pkrGain: -110000,
      usdTotal: 560,
      usdInRs: 154560,
      usdGain: -55440,
    });
    // No studio cost yet: hours still show, money stays empty.
    const noCost = exampleCalc(animation, { perHour: null, usdRate: null, markup: null }, exampleJob());
    expect(noCost.cost).toBeNull();
    expect(noCost.pkrGain).toBeNull();
    expect(noCost.totalHours).toBe(55);
  });

  it("works out cost and profit at the minimum", () => {
    const p = profit(emotes, { perHour: 500, usdRate: 280, markup: null });
    expect(p.cost).toBe(1000);
    expect(p.pkr).toEqual({ min: 1200, gain: 200, pct: 17 });
    expect(p.usd).toEqual({ min: 12, inRs: 3360, gain: 2360, pct: 70 });
    expect(profit(emotes, { perHour: null, usdRate: null, markup: null }).cost).toBeNull();
    expect(profit({ ...emotes, pkr: { price: "900", min: "800" } }, { perHour: 500, usdRate: null, markup: null }).pkr?.gain).toBe(-200);
  });

  it("fills the form from a saved row and keeps one empty step when there are none", () => {
    const form = formFrom({ key: "gif", unit: "each", low: 15, high: 15, min: 12, pkr: null, label: "GIF", hours: 4, steps: [{ qty: 3, pct: 5 }] });
    expect(form).toMatchObject({ key: "gif", name: "GIF", hours: "4", pkr: { price: "", min: "" }, steps: [{ qty: "3", pct: "5" }] });
    expect(form.workSteps).toEqual([{ name: "", hours: "", per: "unit" }]);
    expect(
      formFrom({ key: "gif", unit: "each", low: 15, high: 15, min: 12, label: "GIF", workSteps: [{ name: "Rig", hours: 2, per: "order" }] }).workSteps,
    ).toEqual([{ name: "Rig", hours: "2", per: "order" }]);
  });
});
