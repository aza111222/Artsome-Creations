/** Profit maths shared by the Services list, the edit panel and the Test order. All money in Rs. */

export type ProfitLevel = "good" | "mid" | "bad";

/** Profit as a share of the price, rounded to a whole percent. Negative when the price is below the cost. */
export function profitPct(price: number, cost: number): number {
  return price > 0 ? Math.round(((price - cost) * 100) / price) : 0;
}

/** Green from 30%, yellow from 15%, red below. */
export function profitLevel(pct: number): ProfitLevel {
  return pct >= 30 ? "good" : pct >= 15 ? "mid" : "bad";
}

/** The price that earns `targetPct` of itself as profit, rounded up to the next `step` (100 by default). */
export function suggestPrice(cost: number, targetPct: number, step = 100): number | null {
  if (!(cost > 0) || !(targetPct > 0) || targetPct >= 100) return null;
  const exact = cost / (1 - targetPct / 100);
  return Math.ceil(exact / step - 1e-9) * step;
}

/** Hours with the revision time added (10 -> × 1.1), rounded to 2 decimals. */
export function withRevisions(hours: number, revisionPct: number): number {
  return Math.round(hours * (1 + Math.max(0, revisionPct) / 100) * 100) / 100;
}

/** Productive hours one artist works in a day (9 h shift minus a 1 h break). Used for "days with 1 artist". */
export const ARTIST_DAY_HOURS = 8;
