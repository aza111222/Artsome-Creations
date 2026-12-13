import { suggestPrice, withRevisions } from "@/lib/profit";
import type { RateRow } from "@/lib/rates";

/**
 * The Services list shows one standard order per service: 10 seconds, or 1 item (1 minute).
 * Price, Minimum, Cost and Profit all describe that order, so the once-per-order fee is already inside the number.
 * Saved data stays "price per unit + order fee"; this file only converts between the two.
 */
export const ORDER_SECONDS = 10;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** How many units the standard order has. */
export const orderQty = (unit: RateRow["unit"]): number => (unit === "second" ? ORDER_SECONDS : 1);

/** Order price = units × price per unit + the order fee (paid once). */
export const orderPrice = (unitPrice: number, fee: number, qty: number): number => round2(unitPrice * qty + fee);

/** The price per unit that makes the order cost `order`, keeping the fee. Null when it would be below zero. */
export function unitFromOrder(order: number, fee: number, qty: number): number | null {
  if (!Number.isFinite(order) || qty <= 0) return null;
  const unit = round2((order - fee) / qty);
  return unit >= 0 ? unit : null;
}

/** What the standard order costs the studio: its hours (units + once-per-order) with revision time, at the studio hour cost. */
export function orderCost(
  row: Pick<RateRow, "unit" | "hours" | "orderHours" | "bufferPct">,
  perHour: number | null,
  revisionPct: number,
): number | null {
  const qty = orderQty(row.unit);
  const hours = withRevisions(qty * (row.hours ?? 0) + (row.orderHours ?? 0), row.bufferPct ?? revisionPct);
  return hours > 0 && perHour ? Math.round(hours * perHour) : null;
}

/** Fee and minimum fee of one list: PKR or USD. Zero when the service has none. */
export const feesOf = (row: RateRow, cur: "PKR" | "USD"): { price: number; min: number } => {
  const f = cur === "PKR" ? row.pkrOrder : row.order;
  return { price: f?.price ?? 0, min: f?.min ?? 0 };
};

export type TargetChange = {
  key: string;
  /** Order price and profit now / after. */
  from: number;
  to: number;
  profitFrom: number;
  profitTo: number;
  /** New price and minimum per unit (what gets written into the list). */
  unitLow: number;
  unitMin: number;
};

export type TargetPlan = {
  changes: TargetChange[];
  /** Services left as they are (already at or above the target, or not enough data). */
  same: string[];
  /** Services that cannot reach the target by moving the price per unit: the order fee alone is above the target price. */
  blocked: { key: string; fee: number; want: number }[];
};

export type TargetInput = {
  key: string;
  unit: RateRow["unit"];
  /** Price and minimum per unit in the list (PKR), null when empty or unreadable. */
  low: number | null;
  min: number | null;
  fee: { price: number; min: number };
  /** Cost of the standard order, null when unknown. */
  cost: number | null;
};

const pct = (price: number, cost: number) => (price > 0 ? Math.round(((price - cost) * 100) / price) : 0);

/**
 * Set every service to the target profit: the order price becomes the cost ÷ (1 − target), rounded up to the next Rs 50.
 * The order fee stays; the price per unit moves. `onlyRaise` leaves prices that already earn the target alone.
 * `setMinimum` also moves the minimum to the lowest profit (never above the new price).
 */
export function planTarget(
  rows: TargetInput[],
  opts: { target: number; lowest: number; onlyRaise: boolean; setMinimum: boolean },
): TargetPlan {
  const changes: TargetChange[] = [];
  const same: string[] = [];
  const blocked: TargetPlan["blocked"] = [];
  for (const r of rows) {
    if (r.low == null || r.min == null || r.cost == null || r.cost <= 0) {
      same.push(r.key);
      continue;
    }
    const qty = orderQty(r.unit);
    const now = orderPrice(r.low, r.fee.price, qty);
    const exact = r.cost / (1 - opts.target / 100);
    const want = suggestPrice(r.cost, opts.target, 50);
    if (want == null || (opts.onlyRaise && now >= exact - 1e-9)) {
      same.push(r.key);
      continue;
    }
    if (want === now) {
      same.push(r.key);
      continue;
    }
    const unitLow = unitFromOrder(want, r.fee.price, qty);
    if (unitLow == null) {
      blocked.push({ key: r.key, fee: r.fee.price, want });
      continue;
    }
    let unitMin = r.min;
    if (opts.setMinimum) {
      const minWant = suggestPrice(r.cost, opts.lowest, 50);
      const m = minWant == null ? null : unitFromOrder(minWant, r.fee.min, qty);
      if (m != null) unitMin = m;
    }
    if (unitMin > unitLow) unitMin = unitLow;
    changes.push({ key: r.key, from: now, to: want, profitFrom: pct(now, r.cost), profitTo: pct(want, r.cost), unitLow, unitMin });
  }
  return { changes, same, blocked };
}
