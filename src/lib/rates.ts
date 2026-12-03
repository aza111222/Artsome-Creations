/** Service rates as the Owner edits them on the Rates page. Money is USD. */
export type RateRow = { key: string; unit: "second" | "each"; low: number; high: number; min: number };

/** What the person typed, kept as text so a half typed number is not lost. */
export type RateDraft = { low: string; high: string; min: string };

export type RateError = "number" | "order" | "tooBig";

export const MAX_RATE = 100_000;

export const toDraft = (row: RateRow): RateDraft => ({ low: String(row.low), high: String(row.high), min: String(row.min) });

/** A plain number with at most two decimals, or null. */
export function parseMoney(text: string): number | null {
  const clean = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Number(clean);
}

/** The same rule the database uses: minimum ≤ low ≤ high ≤ 100,000. */
export function checkDraft(draft: RateDraft): RateError | null {
  const low = parseMoney(draft.low);
  const high = parseMoney(draft.high);
  const min = parseMoney(draft.min);
  if (low === null || high === null || min === null) return "number";
  if (high > MAX_RATE) return "tooBig";
  if (min > low || low > high) return "order";
  return null;
}

/** Which boxes to mark red for the first problem found. */
export function badFields(draft: RateDraft): (keyof RateDraft)[] {
  const fields = ["low", "high", "min"] as const;
  const unreadable = fields.filter((field) => parseMoney(draft[field]) === null);
  if (unreadable.length > 0) return unreadable;
  const [low, high, min] = fields.map((field) => parseMoney(draft[field])!);
  if (high > MAX_RATE) return ["high"];
  return [...(min > low ? (["min"] as const) : []), ...(low > high ? (["low", "high"] as const) : [])];
}

export function isChanged(row: RateRow, draft: RateDraft) {
  return parseMoney(draft.low) !== row.low || parseMoney(draft.high) !== row.high || parseMoney(draft.min) !== row.min;
}

/** Rows to send: only the changed ones. Null when any row has an error. */
export function changedRates(rows: RateRow[], drafts: Record<string, RateDraft>) {
  const out: { key: string; low: number; high: number; min: number }[] = [];
  for (const row of rows) {
    const draft = drafts[row.key];
    if (!draft || !isChanged(row, draft)) continue;
    if (checkDraft(draft)) return null;
    out.push({ key: row.key, low: parseMoney(draft.low)!, high: parseMoney(draft.high)!, min: parseMoney(draft.min)! });
  }
  return out;
}

export function rateError(error: { message?: string }) {
  const known = ["not_allowed", "invalid_rate", "service_not_found"] as const;
  return known.find((key) => error.message?.includes(key)) ?? "unknown";
}
