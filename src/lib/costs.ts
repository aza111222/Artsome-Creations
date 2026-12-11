// Kharcha: the same arithmetic the database uses (studio_hour_cost), for live previews in the sheets.

export type ExpenseKind = "rent" | "bills" | "software" | "equipment" | "other";
export type PayType = "fixed" | "contract" | "freelancer";
/** day / week count only the days the studio opens; month / year are the calendar ones. */
export type Every = "day" | "week" | "month" | "year";

export type Expense = { id: string; name: string; kind: ExpenseKind; amount: number; currency: "PKR" | "USD"; every: Every };
export type Member = {
  id: string;
  profile_id: string | null;
  name: string;
  job: string | null;
  pay_type: PayType;
  salary_pkr: number | null;
  is_artist: boolean;
  /** Which shift they sit in. Empty = Flexible (own hours a day, any time). */
  shift_id: string | null;
  /** Their own day in hours (null = the shift's). Flexible needs this. */
  work_hours: number | null;
  /** Their own break (null = the shift's break). */
  work_break: number | null;
  days_per_week: number | null;
  contract_until: string | null;
};
export type HourCost = {
  costs: number;
  artist_pay: number;
  other_pay: number;
  /** Costs + every salary. */
  total: number;
  /** Every salary, artists and the rest. */
  salaries?: number;
  /** Productive hours: scheduled minus non-productive. */
  hours: number;
  /** Artists' scheduled hours a month. */
  hours_scheduled?: number;
  /** Leave, equipment, idle and meetings, added up. */
  nonproductive_hours?: number;
  nonproductive?: { leave: number; equipment: number; idle: number; meeting: number };
  /** Productive ÷ scheduled, in percent. */
  utilization_pct?: number | null;
  artists: number;
  shifts: number;
  /** Days a week any shift runs. */
  days: number;
  /** Open hours a month (all shifts added together). */
  office_hours: number;
  windows: { name: string; start: number; end: number; hours: number; days?: number }[];
  usd_rate: number | null;
  missing_rate: boolean;
  per_hour: number | null;
  artist_part: number | null;
  studio_part: number | null;
  per_office_hour: number | null;
};

/**
 * Rupees a month for one cost: dollars at the rate.
 * day / week are spread over the days the studio actually opens (officeDays a week × 52 ÷ 12).
 * Null when a dollar rate is missing.
 */
export function monthlyRs(e: Pick<Expense, "amount" | "currency" | "every">, usdRate: number | null, officeDays = 0): number | null {
  if (e.currency === "USD" && usdRate == null) return null;
  const rs = e.currency === "USD" ? e.amount * (usdRate ?? 0) : e.amount;
  const perMonth =
    e.every === "year" ? 1 / 12 : e.every === "week" ? 52 / 12 : e.every === "day" ? (officeDays * 52) / 12 : 1;
  return Math.round(rs * perMonth);
}

/** Real work hours a month: (shift − break) × days a week × 52 ÷ 12, one decimal. */
export function monthHours(shift: number, brk: number, days: number): number {
  return Math.round(Math.max(shift - brk, 0) * days * (52 / 12) * 10) / 10;
}

/** Work days in a month: days a week × 52 weeks ÷ 12 months (6 days -> 26). */
export function monthDays(days: number): number {
  return Math.round(days * (52 / 12) * 10) / 10;
}

/** A contract counts until (and on) its last day. */
export function contractEnded(until: string | null, today = new Date().toISOString().slice(0, 10)): boolean {
  return until != null && until < today;
}

export const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;
