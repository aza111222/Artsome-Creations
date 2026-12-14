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

/** The order fee of one list (PKR or USD): its price and minimum. Null when the service has none. */
export type Fee = { price: number; min: number };
export type Fees = { pkr: Fee | null; usd: Fee | null };

export const feesFromRow = (row: RateRow): Fees => ({
  pkr: row.pkrOrder ? { ...row.pkrOrder } : null,
  usd: row.order ? { ...row.order } : null,
});

export const sameFee = (a: Fee | null, b: Fee | null) => (a === null || b === null ? a === b : a.price === b.price && a.min === b.min);

export type TargetChange = {
  key: string;
  /** Order price and profit now / after (equal when only the minimum moves). */
  from: number;
  to: number;
  profitFrom: number;
  profitTo: number;
  /** New price and minimum per unit (what gets written into the list). */
  unitLow: number;
  unitMin: number;
  /** The minimum of the standard order and its profit, now / after; null when the minimum does not move. */
  min: { from: number; to: number; profitFrom: number; profitTo: number } | null;
  /** New PKR order fee, only when it moves (it comes down together with the price). */
  fee: { from: Fee; to: Fee } | null;
};

export type TargetPlan = {
  changes: TargetChange[];
  /** Services left as they are (already at or above the target, or not enough data). */
  same: string[];
};

export type TargetInput = {
  key: string;
  unit: RateRow["unit"];
  /** Price and minimum per unit in the list (PKR), null when empty or unreadable. */
  low: number | null;
  min: number | null;
  /** PKR order fee (zero when the service has none). */
  fee: Fee;
  /** Cost of the standard order, null when unknown. */
  cost: number | null;
};

const pct = (price: number, cost: number) => (price > 0 ? Math.round(((price - cost) * 100) / price) : 0);

/**
 * Move an order to `want`. Going up, only the price per unit moves (the order fee stays).
 * Going down, the price per unit and the order fee come down by the same share, so the fee is never stuck above the new price.
 */
function moveOrder(unit: number, fee: number, qty: number, want: number): { unit: number; fee: number } | null {
  const now = orderPrice(unit, fee, qty);
  if (want >= now || fee <= 0) {
    const u = unitFromOrder(want, fee, qty);
    return u == null ? null : { unit: u, fee };
  }
  const share = want / now;
  const u = Math.round(unit * share);
  const f = round2(want - u * qty);
  return f >= 0 ? { unit: u, fee: f } : { unit: Math.floor((want / qty)), fee: 0 };
}

/**
 * Set every service to the target profit: the order price becomes the cost ÷ (1 − target), rounded up to the next Rs 50.
 * `setPrice` (default on) moves the prices; `onlyRaise` leaves prices that already earn the target alone.
 * `setMinimum` moves the minimum to the lowest profit, on its own or together with the price (never above the price).
 */
export function planTarget(
  rows: TargetInput[],
  opts: { target: number; lowest: number; onlyRaise: boolean; setMinimum: boolean; setPrice?: boolean },
): TargetPlan {
  const changes: TargetChange[] = [];
  const same: string[] = [];
  const setPrice = opts.setPrice ?? true;
  for (const r of rows) {
    if (r.low == null || r.min == null || r.cost == null || r.cost <= 0) {
      same.push(r.key);
      continue;
    }
    const qty = orderQty(r.unit);
    const now = orderPrice(r.low, r.fee.price, qty);
    let unitLow = r.low;
    let feePrice = r.fee.price;
    if (setPrice) {
      const exact = r.cost / (1 - opts.target / 100);
      const want = suggestPrice(r.cost, opts.target, 50);
      if (want != null && want !== now && !(opts.onlyRaise && now >= exact - 1e-9)) {
        const moved = moveOrder(r.low, r.fee.price, qty, want);
        if (moved != null) {
          unitLow = moved.unit;
          feePrice = moved.fee;
        }
      }
    }
    const minNow = orderPrice(r.min, r.fee.min, qty);
    let unitMin = r.min;
    let feeMin = r.fee.min;
    if (opts.setMinimum) {
      const minWant = suggestPrice(r.cost, opts.lowest, 50);
      const m = minWant == null || minWant === minNow ? null : moveOrder(r.min, r.fee.min, qty, minWant);
      if (m != null) {
        unitMin = m.unit;
        feeMin = m.fee;
      }
    }
    // The minimum never ends above the price, per unit or in the fee.
    if (unitMin > unitLow) unitMin = unitLow;
    if (feeMin > feePrice) feeMin = feePrice;
    const priceMoved = unitLow !== r.low || feePrice !== r.fee.price;
    const minMoved = unitMin !== r.min || feeMin !== r.fee.min;
    if (!priceMoved && !minMoved) {
      same.push(r.key);
      continue;
    }
    const to = orderPrice(unitLow, feePrice, qty);
    const minTo = orderPrice(unitMin, feeMin, qty);
    const feeMoved = feePrice !== r.fee.price || feeMin !== r.fee.min;
    changes.push({
      key: r.key,
      from: now,
      to,
      profitFrom: pct(now, r.cost),
      profitTo: pct(to, r.cost),
      unitLow,
      unitMin,
      min: minMoved ? { from: minNow, to: minTo, profitFrom: pct(minNow, r.cost), profitTo: pct(minTo, r.cost) } : null,
      fee: feeMoved ? { from: { ...r.fee }, to: { price: feePrice, min: feeMin } } : null,
    });
  }
  return { changes, same };
}
