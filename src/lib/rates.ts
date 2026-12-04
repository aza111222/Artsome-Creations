import type { Currency } from "@/lib/order";

/** One price list for a service. */
export type Prices = { low: number; high: number; min: number };

/**
 * Service rates as the Owner edits them on the Rates page: the USD list (low, high, min) and the
 * PKR list (null until the Owner sets it; such a service is not offered to PKR clients).
 */
export type RateRow = { key: string; unit: "second" | "each"; low: number; high: number; min: number; pkr?: Prices | null };

/** What the person typed, kept as text so a half typed number is not lost. */
export type RateDraft = { low: string; high: string; min: string };
/** Both lists being edited: drafts[currency][service]. */
export type RateDrafts = Record<Currency, Record<string, RateDraft>>;

export type RateError = "number" | "order" | "tooBig";

export const MAX_RATE: Record<Currency, number> = { USD: 100_000, PKR: 10_000_000 };

const EMPTY: RateDraft = { low: "", high: "", min: "" };

export const pricesOf = (row: RateRow, cur: Currency): Prices | null =>
  cur === "USD" ? { low: row.low, high: row.high, min: row.min } : (row.pkr ?? null);

export const toDraft = (row: RateRow, cur: Currency = "USD"): RateDraft => {
  const p = pricesOf(row, cur);
  return p ? { low: String(p.low), high: String(p.high), min: String(p.min) } : EMPTY;
};

export const toDrafts = (rows: RateRow[]): RateDrafts => ({
  USD: Object.fromEntries(rows.map((row) => [row.key, toDraft(row, "USD")])),
  PKR: Object.fromEntries(rows.map((row) => [row.key, toDraft(row, "PKR")])),
});

/** A PKR row with all three boxes empty means "no PKR price yet". */
export const isBlank = (draft: RateDraft) => !draft.low.trim() && !draft.high.trim() && !draft.min.trim();

/** A plain number with at most two decimals, or null. */
export function parseMoney(text: string): number | null {
  const clean = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Number(clean);
}

/** The same rule the database uses: minimum ≤ low ≤ high ≤ the limit. PKR may be left empty. */
export function checkDraft(draft: RateDraft, cur: Currency = "USD"): RateError | null {
  if (cur === "PKR" && isBlank(draft)) return null;
  const low = parseMoney(draft.low);
  const high = parseMoney(draft.high);
  const min = parseMoney(draft.min);
  if (low === null || high === null || min === null) return "number";
  if (high > MAX_RATE[cur]) return "tooBig";
  if (min > low || low > high) return "order";
  return null;
}

/** Which boxes to mark red for the first problem found. */
export function badFields(draft: RateDraft, cur: Currency = "USD"): (keyof RateDraft)[] {
  if (cur === "PKR" && isBlank(draft)) return [];
  const fields = ["low", "high", "min"] as const;
  const unreadable = fields.filter((field) => parseMoney(draft[field]) === null);
  if (unreadable.length > 0) return unreadable;
  const [low, high, min] = fields.map((field) => parseMoney(draft[field])!);
  if (high > MAX_RATE[cur]) return ["high"];
  return [...(min > low ? (["min"] as const) : []), ...(low > high ? (["low", "high"] as const) : [])];
}

const same = (p: Prices | null, draft: RateDraft) =>
  p === null ? isBlank(draft) : parseMoney(draft.low) === p.low && parseMoney(draft.high) === p.high && parseMoney(draft.min) === p.min;

export function isChanged(row: RateRow, draft: RateDraft, cur: Currency = "USD") {
  return !same(pricesOf(row, cur), draft);
}

type SendRow = { key: string; low: number; high: number; min: number; low_pkr?: number; high_pkr?: number; min_pkr?: number };

/** Rows to send: only services changed in either list, with both lists. Null when any changed row has an error. */
export function changedRates(rows: RateRow[], drafts: RateDrafts): SendRow[] | null {
  const out: SendRow[] = [];
  for (const row of rows) {
    const usd = drafts.USD[row.key] ?? toDraft(row, "USD");
    const pkr = drafts.PKR[row.key] ?? toDraft(row, "PKR");
    if (!isChanged(row, usd, "USD") && !isChanged(row, pkr, "PKR")) continue;
    if (checkDraft(usd, "USD") || checkDraft(pkr, "PKR")) return null;
    const item: SendRow = { key: row.key, low: parseMoney(usd.low)!, high: parseMoney(usd.high)!, min: parseMoney(usd.min)! };
    if (!isBlank(pkr)) Object.assign(item, { low_pkr: parseMoney(pkr.low)!, high_pkr: parseMoney(pkr.high)!, min_pkr: parseMoney(pkr.min)! });
    out.push(item);
  }
  return out;
}

export function rateError(error: { message?: string }) {
  const known = ["not_allowed", "invalid_rate", "service_not_found"] as const;
  return known.find((key) => error.message?.includes(key)) ?? "unknown";
}
