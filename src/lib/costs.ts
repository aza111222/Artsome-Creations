// Kharcha: the same arithmetic the database uses (studio_hour_cost), for live previews in the sheets.

export type ExpenseKind = "rent" | "bills" | "software" | "equipment" | "other";
export type PayType = "fixed" | "contract" | "freelancer";

export type Expense = { id: string; name: string; kind: ExpenseKind; amount: number; currency: "PKR" | "USD"; every: "month" | "year" };
export type Member = {
  id: string;
  profile_id: string | null;
  name: string;
  job: string | null;
  pay_type: PayType;
  salary_pkr: number | null;
  is_artist: boolean;
  shift_hours: number | null;
  days_per_week: number | null;
  contract_until: string | null;
};
export type HourCost = {
  costs: number;
  artist_pay: number;
  other_pay: number;
  total: number;
  hours: number;
  artists: number;
  shift: number;
  break: number;
  days: number;
  usd_rate: number | null;
  missing_rate: boolean;
  per_hour: number | null;
  artist_part: number | null;
  studio_part: number | null;
  office: number;
  longest: number;
  office_hours: number;
  per_office_hour: number | null;
};

/** Rupees a month for one cost: dollars at the rate, a yearly amount split over 12. Null when a dollar rate is missing. */
export function monthlyRs(e: Pick<Expense, "amount" | "currency" | "every">, usdRate: number | null): number | null {
  if (e.currency === "USD" && usdRate == null) return null;
  const rs = e.currency === "USD" ? e.amount * (usdRate ?? 0) : e.amount;
  return Math.round(rs / (e.every === "year" ? 12 : 1));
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
