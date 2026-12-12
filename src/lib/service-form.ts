import type { Currency } from "@/lib/order";
import { MAX_RATE, parseMoney, type RateRow, type WorkStepPer } from "@/lib/rates";
import type { Task, TaskPart } from "@/lib/tasks";

export type Unit = "second" | "each" | "minute";
export type StepDraft = { qty: string; pct: string };
/** A step of a service. Steps come from the Tasks library: the name and hours are the task's, not typed here. */
export type WorkStepDraft = { taskId?: string | null; name: string; hours: string; per: WorkStepPer };

/** One price list as typed: per unit (price, min) and once per order (order, orderMin). */
export type MoneyDraft = { price: string; min: string; order: string; orderMin: string };
export type AddonDraft = { name: string; hours: string; animPct: string; usd: { price: string; min: string }; pkr: { price: string; min: string } };

export type ExampleDraft = { simple: string; medium: string; hard: string };
/** One example per Part and level, as typed. */
export type ExamplesDraft = Record<TaskPart, ExampleDraft>;
export const emptyExamples = (): ExamplesDraft => ({
  character: { simple: "", medium: "", hard: "" },
  background: { simple: "", medium: "", hard: "" },
  overall: { simple: "", medium: "", hard: "" },
});

/** The Add / Edit service panel, as typed. */
export type ServiceForm = {
  key: string | null;
  name: string;
  nameUr: string;
  hint: string;
  unit: Unit;
  hours: string;
  /** Revision buffer on the hours, in percent. */
  buffer: string;
  active: boolean;
  usd: MoneyDraft;
  pkr: MoneyDraft;
  steps: StepDraft[];
  workSteps: WorkStepDraft[];
  addons: AddonDraft[];
  /** File types clients can pick. */
  outputs: string[];
  examples: ExamplesDraft;
};

export type ServiceError = "name" | "usd" | "pkr" | "order" | "step" | "stepBelowMin" | "workStep" | "buffer" | "addon";
export type Costs = {
  perHour: number | null;
  usdRate: number | null;
  markup: number | null;
  /** True when perHour is worked out in Kharcha (team + costs), not typed by hand. */
  fromTeam?: boolean;
  manualPerHour?: number | null;
  studioPart?: number | null;
  /** Studio-wide: the profit the studio aims for (% of the price), the lowest it accepts, and extra time for revisions (%). */
  targetProfit?: number | null;
  lowestProfit?: number | null;
  revisionPct?: number | null;
  /** Studio-wide: Medium and Hard cost this many times Simple (Simple is x1). */
  difficultyMedium?: number | null;
  difficultyHard?: number | null;
};

/** USD from a PKR price: plus the abroad %, at the dollar rate, rounded up to a whole dollar. Null when not set up. */
export function toUsd(pkr: number | null, costs: Costs): number | null {
  if (pkr == null || !costs.usdRate || costs.markup == null) return null;
  const cents = Math.round((pkr * (100 + costs.markup)) / costs.usdRate);
  return Math.ceil(cents / 100);
}

const text = (n: number | null | undefined) => (n == null ? "" : String(n));
const round2 = (n: number) => Math.round(n * 100) / 100;
const emptyMoney = (): MoneyDraft => ({ price: "", min: "", order: "", orderMin: "" });

export const emptyForm = (): ServiceForm => ({
  key: null,
  name: "",
  nameUr: "",
  hint: "",
  unit: "each",
  hours: "",
  buffer: "10",
  active: true,
  usd: emptyMoney(),
  pkr: emptyMoney(),
  steps: [],
  workSteps: [],
  addons: [],
  outputs: [],
  examples: emptyExamples(),
});

/** The step as the Tasks library has it now (name and hours follow the task). */
export const stepFromTask = (task: Task): WorkStepDraft => ({
  taskId: task.id,
  name: task.name,
  hours: String(task.hours),
  per: task.basis === "order" ? "order" : "unit",
});

export const formFrom = (row: RateRow, tasks: Task[] = []): ServiceForm => {
  const workSteps: WorkStepDraft[] = (row.workSteps ?? []).map((w) => {
    const task = w.taskId ? tasks.find((x) => x.id === w.taskId) : undefined;
    return task ? stepFromTask(task) : { taskId: w.taskId ?? null, name: w.name, hours: String(w.hours), per: w.per };
  });
  return {
    key: row.key,
    name: row.label ?? row.key,
    nameUr: row.nameUr ?? "",
    hint: row.hint ?? "",
    unit: row.unit,
    hours: text(row.hours),
    buffer: text(row.bufferPct ?? 10),
    active: row.active ?? true,
    usd: { price: text(row.low), min: text(row.min), order: text(row.order?.price), orderMin: text(row.order?.min) },
    pkr: row.pkr
      ? { price: text(row.pkr.low), min: text(row.pkr.min), order: text(row.pkrOrder?.price), orderMin: text(row.pkrOrder?.min) }
      : emptyMoney(),
    steps: (row.steps ?? []).map((s) => ({ qty: String(s.qty), pct: String(s.pct) })),
    workSteps,
    addons: (row.addons ?? []).map((a) => ({
      name: a.name,
      hours: String(a.hours),
      animPct: String(a.animPct),
      usd: { price: text(a.usd.price), min: text(a.usd.min) },
      pkr: a.pkr ? { price: text(a.pkr.price), min: text(a.pkr.min) } : { price: "", min: "" },
    })),
    outputs: row.outputs ?? [],
    examples: (["character", "background", "overall"] as const).reduce((all, part) => {
      const e = row.examples?.[part];
      all[part] = { simple: e?.simple ?? "", medium: e?.medium ?? "", hard: e?.hard ?? "" };
      return all;
    }, emptyExamples()),
  };
};

/** Price after a package step, rounded like the database (2 decimals). */
export const stepPrice = (price: number, pct: number) => Math.round(price * (100 - pct)) / 100;

const wholeQty = (s: string) => (/^\d{1,6}$/.test(s.trim()) ? Number(s.trim()) : null);
const WORK_STEP_PERS = new Set<WorkStepPer>(["order", "unit"]);

/** Summarize work steps into per-unit hours (unit) and fixed per-order hours (order). */
export function workStepSummary(workSteps: WorkStepDraft[]) {
  let perUnitHours = 0;
  let fixedOrderHours = 0;
  for (const w of workSteps) {
    const h = parseMoney(w.hours);
    if (h === null || h <= 0) continue;
    if (w.per === "order") fixedOrderHours += h;
    else perUnitHours += h;
  }
  return {
    perUnitHours: Math.min(round2(perUnitHours), 1000),
    fixedOrderHours: Math.min(round2(fixedOrderHours), 1000),
  };
}

/** Per-unit hours used for cost/profit: the sum of the unit steps. */
export function effectiveHours(form: ServiceForm): number {
  return workStepSummary(form.workSteps).perUnitHours;
}

/** 10 -> 1.1. A wrong or empty buffer counts as 0. */
export function bufferFactor(form: Pick<ServiceForm, "buffer">): number {
  const pct = parseMoney(form.buffer);
  return 1 + (pct !== null && pct >= 0 && pct <= 100 ? pct / 100 : 0);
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

/** Both boxes or none; the minimum never above the price. */
const moneyOk = (price: string, min: string, limit: number) => {
  if (!price.trim() && !min.trim()) return true;
  const p = parseMoney(price);
  const m = parseMoney(min);
  return p !== null && m !== null && m <= p && p <= limit;
};

/** The same rules the database uses. Empty object = fine. */
export function checkForm(form: ServiceForm): Partial<Record<ServiceError, true>> {
  const errors: Partial<Record<ServiceError, true>> = {};
  if (!form.name.trim() || form.name.trim().length > 60 || form.nameUr.trim().length > 60) errors.name = true;
  const buffer = parseMoney(form.buffer);
  if (buffer === null || buffer < 0 || buffer > 100) errors.buffer = true;
  // Steps are required: a service without any has no hours, so no cost and no delivery date.
  if (form.workSteps.length === 0 || form.workSteps.length > 30) errors.workStep = true;
  for (const w of form.workSteps) {
    const h = parseMoney(w.hours);
    if (!w.name.trim() || w.name.trim().length > 60 || h === null || h <= 0 || h > 1000 || !WORK_STEP_PERS.has(w.per)) {
      errors.workStep = true;
    }
  }
  for (const c of ["USD", "PKR"] as Currency[]) {
    const box = form[c === "USD" ? "usd" : "pkr"];
    const limit = MAX_RATE[c];
    const optional = c === "PKR";
    const empty = !box.price.trim() && !box.min.trim();
    if (optional && empty) continue;
    if (empty) {
      if (c === "USD") errors.usd = true;
      else errors.pkr = true;
      continue;
    }
    if (!moneyOk(box.price, box.min, limit)) {
      if (c === "USD") errors.usd = true;
      else errors.pkr = true;
    }
    // Per-order price is optional, but its two boxes go together.
    if (!moneyOk(box.order, box.orderMin, limit) || (!box.order.trim() !== !box.orderMin.trim())) errors.order = true;
  }
  const seen = new Set<number>();
  for (const s of form.steps) {
    const qty = wholeQty(s.qty);
    const pct = parseMoney(s.pct);
    if (qty === null || qty < 2 || qty > 100000 || seen.has(qty) || pct === null || pct <= 0 || pct >= 100) errors.step = true;
    if (qty !== null) seen.add(qty);
  }
  if (form.steps.length > 10) errors.step = true;
  if (!errors.step && !errors.usd && !errors.pkr && stepsBelowMin(form).length > 0) errors.stepBelowMin = true;

  if (form.addons.length > 20) errors.addon = true;
  for (const a of form.addons) {
    const h = parseMoney(a.hours);
    const pct = parseMoney(a.animPct);
    const pkrFilled = Boolean(a.pkr.price.trim() || a.pkr.min.trim());
    if (
      !a.name.trim() ||
      a.name.trim().length > 40 ||
      h === null ||
      h <= 0 ||
      h > 1000 ||
      pct === null ||
      pct < 0 ||
      pct > 500 ||
      !moneyOk(a.usd.price, a.usd.min, MAX_RATE.USD) ||
      !a.usd.price.trim() ||
      !a.usd.min.trim() ||
      !moneyOk(a.pkr.price, a.pkr.min, MAX_RATE.PKR) ||
      (pkrFilled && !(a.pkr.price.trim() && a.pkr.min.trim()))
    ) {
      errors.addon = true;
    }
  }
  return errors;
}

/** What save_service takes. Only call after checkForm is empty. */
export function toPayload(form: ServiceForm) {
  const summary = workStepSummary(form.workSteps);
  const money = (box: MoneyDraft) => ({
    price: parseMoney(box.price),
    min: parseMoney(box.min),
    order: box.order.trim() ? parseMoney(box.order) : null,
    order_min: box.orderMin.trim() ? parseMoney(box.orderMin) : null,
  });
  const pkrEmpty = !form.pkr.price.trim() && !form.pkr.min.trim();
  return {
    key: form.key,
    name: form.name.trim(),
    name_ur: form.nameUr.trim() || null,
    hint: form.hint.trim() || null,
    unit: form.unit,
    hours: summary.perUnitHours,
    fixed_order_hours: summary.fixedOrderHours,
    buffer_pct: parseMoney(form.buffer),
    active: form.active,
    usd: money(form.usd),
    pkr: pkrEmpty ? null : money(form.pkr),
    steps: form.steps
      .map((s) => ({ qty: Number(s.qty.trim()), pct: parseMoney(s.pct) }))
      .sort((a, b) => a.qty - b.qty),
    work_steps: form.workSteps.map((w) => ({
      task_id: w.taskId ?? null,
      name: w.name.trim(),
      hours: parseMoney(w.hours),
      per: w.per,
    })),
    addons: form.addons.map((a) => ({
      name: a.name.trim(),
      hours: parseMoney(a.hours),
      anim_pct: parseMoney(a.animPct),
      usd: { price: parseMoney(a.usd.price), min: parseMoney(a.usd.min) },
      pkr: a.pkr.price.trim() ? { price: parseMoney(a.pkr.price), min: parseMoney(a.pkr.min) } : null,
    })),
    outputs: form.outputs,
  };
}

/** What save_difficulty_examples takes: the Parts that have at least one example. */
export function examplesPayload(examples: ExamplesDraft) {
  return (["character", "background", "overall"] as const)
    .map((part) => ({ part, ...examples[part] }))
    .filter((e) => e.simple.trim() || e.medium.trim() || e.hard.trim());
}

export const examplesTooLong = (examples: ExamplesDraft) =>
  Object.values(examples).some((e) => [e.simple, e.medium, e.hard].some((x) => x.trim().length > 160));

/** Cost per unit and per order (buffered hours × rate), plus the profit at each minimum. */
export function profit(form: ServiceForm, costs: Costs) {
  const summary = workStepSummary(form.workSteps);
  const factor = bufferFactor(form);
  const unitHours = round2(summary.perUnitHours * factor);
  const orderHours = round2(summary.fixedOrderHours * factor);
  const cost = costs.perHour != null && unitHours > 0 ? round2(unitHours * costs.perHour) : null;
  const orderCost = costs.perHour != null && orderHours > 0 ? round2(orderHours * costs.perHour) : null;
  const pctOf = (spend: number, base: number) => (base > 0 ? Math.round(((base - spend) * 100) / base) : 0);
  const rsGain = (min: number | null, spend: number | null) =>
    min !== null && spend !== null ? { min, gain: round2(min - spend), pct: pctOf(spend, min) } : null;
  const usdGain = (usdMin: number | null, spend: number | null) => {
    const rs = usdMin !== null && costs.usdRate != null ? round2(usdMin * costs.usdRate) : null;
    return usdMin !== null && spend !== null && rs !== null ? { min: usdMin, inRs: rs, gain: round2(rs - spend), pct: pctOf(spend, rs) } : null;
  };
  return {
    cost,
    orderCost,
    perUnitHours: summary.perUnitHours,
    unitHours,
    fixedOrderHours: summary.fixedOrderHours,
    orderHours,
    bufferPct: parseMoney(form.buffer) ?? 0,
    pkr: rsGain(parseMoney(form.pkr.min), cost),
    pkrOrder: rsGain(parseMoney(form.pkr.orderMin), orderCost),
    usd: usdGain(parseMoney(form.usd.min), cost),
    usdOrder: usdGain(parseMoney(form.usd.orderMin), orderCost),
  };
}

/** One add-on the test order has picked, with how many. */
export type ChosenAddon = { hours: number; animPct: number; price: number; min: number; qty: number };

export type OrderInput = {
  unitHours: number;
  orderHours: number;
  bufferPct: number;
  unitPrice: number | null;
  unitMin: number | null;
  orderPrice: number | null;
  orderMin: number | null;
  perHour: number | null;
  teamHoursPerDay: number | null;
};

/**
 * The test order: what an order of one service (and its add-ons) takes and earns.
 * M = 1 + sum(qty × animation %) lifts the per-unit hours, price and minimum; the per-order part does not move.
 */
export function orderMath(input: OrderInput, qty: number, chosen: ChosenAddon[]) {
  const mul = round2(1 + chosen.reduce((s, a) => s + (a.qty * a.animPct) / 100, 0));
  const unitHours = round2(qty * input.unitHours * mul);
  const orderHours = round2(input.orderHours);
  const addonHours = round2(chosen.reduce((s, a) => s + a.qty * a.hours, 0));
  const rawHours = round2(unitHours + orderHours + addonHours);
  const bufferHours = round2((rawHours * input.bufferPct) / 100);
  const totalHours = round2(rawHours + bufferHours);
  const unitPrice = round2(qty * (input.unitPrice ?? 0) * mul);
  const orderPrice = round2(input.orderPrice ?? 0);
  const addonPrice = round2(chosen.reduce((s, a) => s + a.qty * a.price, 0));
  const clientPrice = round2(unitPrice + orderPrice + addonPrice);
  const unitMin = round2(qty * (input.unitMin ?? 0) * mul);
  const orderMin = round2(input.orderMin ?? 0);
  const addonMin = round2(chosen.reduce((s, a) => s + a.qty * a.min, 0));
  const clientMin = round2(unitMin + orderMin + addonMin);
  const cost = input.perHour != null ? round2(totalHours * input.perHour) : null;
  const pct = (gain: number, price: number) => (price > 0 ? Math.round((gain * 100) / price) : 0);
  return {
    qty,
    mul,
    unitHours,
    orderHours,
    addonHours,
    rawHours,
    bufferHours,
    totalHours,
    unitPrice,
    orderPrice,
    addonPrice,
    clientPrice,
    unitMin,
    orderMin,
    addonMin,
    clientMin,
    cost,
    profitPrice: cost === null ? null : round2(clientPrice - cost),
    profitPricePct: cost === null ? null : pct(clientPrice - cost, clientPrice),
    profitMin: cost === null ? null : round2(clientMin - cost),
    profitMinPct: cost === null ? null : pct(clientMin - cost, clientMin),
    days: input.teamHoursPerDay ? Math.ceil(totalHours / input.teamHoursPerDay) : null,
  };
}

export function serviceError(error: { message?: string }) {
  const known = ["not_allowed", "service_name_taken", "step_below_min", "invalid_step", "invalid_work_step", "invalid_rate", "invalid_service", "service_in_use", "service_not_found", "invalid_addon"] as const;
  return known.find((key) => error.message?.includes(key)) ?? "unknown";
}
