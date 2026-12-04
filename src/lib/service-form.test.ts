import { describe, expect, it } from "vitest";
import { checkForm, emptyForm, formFrom, profit, stepPrice, stepsBelowMin, toPayload, type ServiceForm } from "./service-form";

const emotes: ServiceForm = {
  ...emptyForm(),
  name: "Animated emotes",
  hours: "2",
  usd: { price: "15", min: "12" },
  pkr: { price: "1500", min: "1200" },
  steps: [
    { qty: "5", pct: "10" },
    { qty: "10", pct: "15" },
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
      active: true,
      usd: { price: 15, min: 12 },
      pkr: null,
      steps: [
        { qty: 5, pct: 10 },
        { qty: 10, pct: 15 },
      ],
      outputs: [],
    });
  });

  it("works out cost and profit at the minimum", () => {
    const p = profit(emotes, { perHour: 500, usdRate: 280, markup: null });
    expect(p.cost).toBe(1000);
    expect(p.pkr).toEqual({ min: 1200, gain: 200, pct: 17 });
    expect(p.usd).toEqual({ min: 12, inRs: 3360, gain: 2360, pct: 70 });
    expect(profit(emotes, { perHour: null, usdRate: null, markup: null }).cost).toBeNull();
    expect(profit({ ...emotes, pkr: { price: "900", min: "800" } }, { perHour: 500, usdRate: null, markup: null }).pkr?.gain).toBe(-200);
  });

  it("fills the form from a saved row", () => {
    const form = formFrom({ key: "gif", unit: "each", low: 15, high: 15, min: 12, pkr: null, label: "GIF", hours: 4, steps: [{ qty: 3, pct: 5 }] });
    expect(form).toMatchObject({ key: "gif", name: "GIF", hours: "4", pkr: { price: "", min: "" }, steps: [{ qty: "3", pct: "5" }] });
  });
});
