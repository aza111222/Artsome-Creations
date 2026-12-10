import type { Currency } from "@/lib/order";
import { MAX_RATE, parseMoney, type RateRow, type WorkStepPer } from "@/lib/rates";

export type Unit = "second" | "each" | "minute";
export type StepDraft = { qty: string; pct: string };
export type WorkStepDraft = { name: string; hours: string; per: WorkStepPer; everyN: string };

/** The Add / Edit service panel, as typed. */
export type ServiceForm = {
  key: string | null;
  name: string;
  nameUr: string;
  hint: string;
  unit: Unit;
  hours: string;
  active: boolean;
  usd: { price: string; min: string };
  pkr: { price: string; min: string };
  steps: StepDraft[];
  workSteps: WorkStepDraft[];
  /** File types clients can pick. */
  outputs: string[];
};

export type ServiceError = "name" | "hours" | "usd" | "pkr" | "step" | "stepBelowMin" | "workStep";
export type Costs = {
  perHour: number | null;
  usdRate: number | null;
  markup: number | null;
  /** True when perHour is worked out in Kharcha (team + costs), not typed by hand. */
  fromTeam?: boolean;
  manualPerHour?: number | null;
  studioPart?: number | null;
};

/** USD from a PKR price: plus the abroad %, at the dollar rate, rounded up to a whole dollar. Null when not set up. */
export function toUsd(pkr: number | null, costs: Costs): number | null {
  if (pkr == null || !costs.usdRate || costs.markup == null) return null;
  const cents = Math.round((pkr * (100 + costs.markup)) / costs.usdRate);
  return Math.ceil(cents / 100);
}

const text = (n: number | null | undefined) => (n == null ? "" : String(n));

export const emptyForm = (): ServiceForm => ({
  key: null,
  name: "",
  nameUr: "",
  hint: "",
  unit: "each",
  hours: "",
  active: true,
  usd: { price: "", min: "" },
  pkr: { price: "", min: "" },
  steps: [],
  workSteps: [],
  outputs: [],
});

export const formFrom = (row: RateRow): ServiceForm => ({
  key: row.key,
  name: row.label ?? row.key,
  nameUr: row.nameUr ?? "",
  hint: row.hint ?? "",
  unit: row.unit,
  hours: text(row.hours),
  active: row.active ?? true,
  usd: { price: text(row.low), min: text(row.min) },
  pkr: row.pkr ? { price: text(row.pkr.low), min: text(row.pkr.min) } : { price: "", min: "" },
  steps: (row.steps ?? []).map((s) => ({ qty: String(s.qty), pct: String(s.pct) })),
  workSteps: (row.workSteps ?? []).map((w) => ({
    name: w.name,
    hours: String(w.hours),
    per: w.per,
    everyN: w.everyN != null ? String(w.everyN) : "",
  })),
  outputs: row.outputs ?? [],
});

/** Price after a package step, rounded like the database (2 decimals). */
export const stepPrice = (price: number, pct: number) => Math.round(price * (100 - pct)) / 100;

const wholeQty = (s: string) => (/^\d{1,6}$/.test(s.trim()) ? Number(s.trim()) : null);
const WORK_STEP_PERS = new Set<WorkStepPer>(["order", "unit", "character", "background", "drawing", "every_n"]);

/** Summarize work steps into per-unit hours (unit + every_n) and fixed per-order hours. */
export function workStepSummary(workSteps: WorkStepDraft[]) {
  let perUnitHours = 0;
  let fixedOrderHours = 0;
  let hasExtra = false;
  for (const w of workSteps) {
    const h = parseMoney(w.hours);
    if (h === null || h <= 0) continue;
    if (w.per === "unit") {
      perUnitHours += h;
    } else if (w.per === "every_n") {
      const n = wholeQty(w.everyN);
      if (n !== null && n >= 1) perUnitHours += Math.round((h / n) * 100) / 100;
    } else if (w.per === "order") {
      fixedOrderHours += h;
      hasExtra = true;
    } else {
      hasExtra = true;
    }
  }
  return {
    perUnitHours: Math.min(Math.round(perUnitHours * 100) / 100, 1000),
    fixedOrderHours: Math.round(fixedOrderHours * 100) / 100,
    hasExtra,
  };
}

/** Per-unit hours used for cost/profit: computed from work steps when present, otherwise manual hours. */
export function effectiveHours(form: ServiceForm): number | null {
  if (form.workSteps.length > 0) return workStepSummary(form.workSteps).perUnitHours;
  return form.hours.trim() === "" ? 0 : parseMoney(form.hours);
}

/** Which package steps go below a minimum (by index). */
export function stepsBelowMin(form: ServiceForm): number[] {
  const lists = (["usd", "pkr"] as const)
    .map((c) => ({ price: parseMoney(form[c].price), min: parseMoney(form[c].min) }))
    .filter((p): p is { price: number; min: number } => p.price !== null && p.min !== null);
  return form.steps.flatMap((s, i) => {
    const pct = parseMoney(s.pct);
    return pct !== null && pct > 0 && pct < 100 && lists.some((p) => stepPrice(p.price, pct) < p.min) ? [i] : [];
  });
}

/** The same rules the database uses. Empty object = fine. */
export function checkForm(form: ServiceForm): Partial<Record<ServiceError, true>> {
  const errors: Partial<Record<ServiceError, true>> = {};
  if (!form.name.trim() || form.name.trim().length > 60 || form.nameUr.trim().length > 60) errors.name = true;
  if (form.workSteps.length === 0) {
    const hours = form.hours.trim() === "" ? 0 : parseMoney(form.hours);
    if (hours === null || hours > 1000) errors.hours = true;
  } else {
    if (form.workSteps.length > 30) errors.workStep = true;
    for (const w of form.workSteps) {
      const h = parseMoney(w.hours);
      const n = w.per === "every_n" ? wholeQty(w.everyN) : null;
      if (
        !w.name.trim() ||
        w.name.trim().length > 60 ||
        h === null ||
        h <= 0 ||
        h > 1000 ||
        !WORK_STEP_PERS.has(w.per) ||
        (w.per === "every_n" && (n === null || n < 1 || n > 10000))
      ) {
        errors.workStep = true;
      }
    }
  }
  const list = (c: Currency, optional: boolean) => {
    const box = form[c === "USD" ? "usd" : "pkr"];
    if (optional && !box.price.trim() && !box.min.trim()) return true;
    const price = parseMoney(box.price);
    const min = parseMoney(box.min);
    return price !== null && min !== null && min <= price && price <= MAX_RATE[c];
  };
  if (!list("USD", false)) errors.usd = true;
  if (!list("PKR", true)) errors.pkr = true;
  const seen = new Set<number>();
  for (const s of form.steps) {
    const qty = wholeQty(s.qty);
    const pct = parseMoney(s.pct);
    if (qty === null || qty < 2 || qty > 100000 || seen.has(qty) || pct === null || pct <= 0 || pct >= 100) errors.step = true;
    if (qty !== null) seen.add(qty);
  }
  if (form.steps.length > 10) errors.step = true;
  if (!errors.step && !errors.usd && !errors.pkr && stepsBelowMin(form).length > 0) errors.stepBelowMin = true;
  return errors;
}

/** What save_service takes. Only call after checkForm is empty. */
export function toPayload(form: ServiceForm) {
  const pkrEmpty = !form.pkr.price.trim() && !form.pkr.min.trim();
  const hours = form.workSteps.length > 0 ? workStepSummary(form.workSteps).perUnitHours : (form.hours.trim() === "" ? 0 : parseMoney(form.hours));
  return {
    key: form.key,
    name: form.name.trim(),
    name_ur: form.nameUr.trim() || null,
    hint: form.hint.trim() || null,
    unit: form.unit,
    hours,
    active: form.active,
    usd: { price: parseMoney(form.usd.price), min: parseMoney(form.usd.min) },
    pkr: pkrEmpty ? null : { price: parseMoney(form.pkr.price), min: parseMoney(form.pkr.min) },
    steps: form.steps
      .map((s) => ({ qty: Number(s.qty.trim()), pct: parseMoney(s.pct) }))
      .sort((a, b) => a.qty - b.qty),
    work_steps: form.workSteps.map((w) => ({
      name: w.name.trim(),
      hours: parseMoney(w.hours),
      per: w.per,
      every_n: w.per === "every_n" ? Number(w.everyN.trim()) : null,
    })),
    outputs: form.outputs,
  };
}

/**
 * Cost of one unit (hours × studio cost per hour, in rupees) and the profit at each minimum.
 * Null parts mean the Owner has not set the studio cost (or the dollar rate) yet.
 */
export function profit(form: ServiceForm, costs: Costs) {
  const summary = workStepSummary(form.workSteps);
  const hours = effectiveHours(form) ?? 0;
  const cost = costs.perHour != null && hours > 0 ? Math.round(hours * costs.perHour * 100) / 100 : null;
  const fixedOrderCost =
    costs.perHour != null && summary.fixedOrderHours > 0 ? Math.round(summary.fixedOrderHours * costs.perHour * 100) / 100 : null;
  const pkrMin = parseMoney(form.pkr.min);
  const usdMin = parseMoney(form.usd.min);
  const usdInRs = usdMin !== null && costs.usdRate != null ? Math.round(usdMin * costs.usdRate * 100) / 100 : null;
  const pct = (gain: number, price: number) => (price > 0 ? Math.round((gain * 100) / price) : 0);
  return {
    cost,
    perUnitHours: hours,
    fixedOrderHours: summary.fixedOrderHours,
    fixedOrderCost,
    pkr: cost !== null && pkrMin !== null && form.pkr.price.trim() ? { min: pkrMin, gain: pkrMin - cost, pct: pct(pkrMin - cost, pkrMin) } : null,
    usd: cost !== null && usdMin !== null && usdInRs !== null ? { min: usdMin, inRs: usdInRs, gain: usdInRs - cost, pct: pct(usdInRs - cost, usdInRs) } : null,
  };
}

export function serviceError(error: { message?: string }) {
  const known = ["not_allowed", "service_name_taken", "step_below_min", "invalid_step", "invalid_work_step", "invalid_rate", "invalid_service", "service_in_use", "service_not_found"] as const;
  return known.find((key) => error.message?.includes(key)) ?? "unknown";
}
