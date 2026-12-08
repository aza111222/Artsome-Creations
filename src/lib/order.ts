/** What order_status() returns. Clients and sales staff read it; the PM never does. */
export type OrderStatus = "awaiting_advance" | "checking" | "advance_rejected" | "started";
export type Currency = "PKR" | "USD";
export type MethodKind = "bank" | "wallet" | "payoneer" | "other";
export type PayMethod = { id: string; kind: MethodKind; provider: string; title: string; number: string; auto: boolean; qr_path: string | null };
export type WorkHours = { windows: { name: string; start: number; end: number; hours: number; days?: number }[]; avg_minutes: number | null };
export type Invoice = {
  no: string;
  date: string;
  lines: { service: string; unit: "second" | "each"; qty: number; amount: number }[];
  discount: number;
  rush: number;
  paid: { amount: number; date: string; method: string | null; tid: string | null }[];
  balance: number;
};
export type OrderData = {
  id: string;
  code: string;
  status: OrderStatus;
  currency: Currency;
  total: number;
  advance_pct: number;
  advance_amount: number;
  started_at: string | null;
  pm_name: string | null;
  invoice_no: string | null;
  methods: PayMethod[] | null;
  hours: WorkHours;
  payment: {
    id: string;
    status: "submitted" | "received" | "rejected";
    note: string | null;
    proof_path: string | null;
    tid: string | null;
    method: string | null;
    auto: boolean;
    submitted_at: string;
    checked_at: string | null;
  } | null;
  invoice: Invoice | null;
};

/** Money in the order's currency: PKR without decimals, USD with two. */
export function cash(amount: number, currency: Currency = "USD"): string {
  const n = Number(amount);
  return currency === "PKR"
    ? `PKR ${Math.round(n).toLocaleString("en-US")}`
    : `USD ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Same cleaning as the database: no spaces, capitals. */
export const cleanTid = (text: string) => text.replace(/\s/g, "").toUpperCase();
export const tidOk = (text: string) => /^[A-Z0-9-]{3,60}$/.test(cleanTid(text));

/** Is the accounts team at work at this moment (Pakistan time)? days: Mon = 1, Tue = 2 ... Sun = 64.
 * Hours may pass midnight (21 to 6): the day ticked is the day the shift starts. */
export function atWork(hours: { start: number; end: number; days: number }, now = new Date()): boolean {
  const pkt = new Date(now.getTime() + (5 * 60 + now.getTimezoneOffset()) * 60000);
  const day = (pkt.getDay() + 6) % 7; // Mon = 0
  const h = pkt.getHours();
  const s = Number(hours.start);
  const e = Number(hours.end);
  const on = (d: number) => (Number(hours.days) & (1 << d)) !== 0;
  if (e > s) return on(day) && h >= s && h < e;
  return (on(day) && h >= s) || (on((day + 6) % 7) && h < e);
}

/** Office shift from a start hour and a length: the end hour (1..24, wraps past midnight) and whether it is the next day. */
export function shiftEnd(start: number, length: number): { end: number; nextDay: boolean } {
  const raw = start + length;
  return raw <= 24 ? { end: raw, nextDay: false } : { end: raw - 24, nextDay: true };
}

/** 12-hour clock parts for an hour 0..24: 21 -> { hour: 9, half: "PM" }, 0 or 24 -> { hour: 12, half: "AM" }. */
export function clock(h: number): { hour: number; half: "AM" | "PM" } {
  const x = ((h % 24) + 24) % 24;
  return { hour: x % 12 === 0 ? 12 : x % 12, half: x < 12 ? "AM" : "PM" };
}

/** Length in hours of a saved shift (start, end). */
export const shiftLength = (start: number, end: number) => ((end - start + 24) % 24) || 24;

/** "2 h" or "40 min" from minutes. */
export const minutesText = (m: number) => (m >= 90 ? `${Math.round(m / 60)} h` : `${Math.max(1, Math.round(m))} min`);

export const PROOF_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const PROOF_MAX = 5 * 1024 * 1024;

/** Why a file cannot be used as payment proof, or null when it can. */
export function proofProblem(file: { type: string; size: number }): "type" | "size" | null {
  if (!(PROOF_TYPES as readonly string[]).includes(file.type)) return "type";
  if (file.size > PROOF_MAX) return "size";
  return null;
}

/** Storage path for a proof: <order id>/<time>-<safe name>. Same rule as the database check. */
export function proofPath(orderId: string, fileName: string, now = Date.now()): string {
  const dot = fileName.lastIndexOf(".");
  const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) : "";
  const base = (dot > 0 ? fileName.slice(0, dot) : fileName).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "proof";
  return `${orderId}/${now}-${base}${ext ? `.${ext}` : ""}`;
}

/** IBAN in groups of four, easier to read and type. */
export const groupIban = (iban: string) => iban.replace(/(.{4})/g, "$1 ").trim();

const ORDER_ERRORS = ["order_not_found", "order_started", "invalid_file", "invalid_tid", "invalid_method", "tid_used", "payment_not_waiting", "quote_not_open", "quote_expired", "lead_closed", "quote_not_found"] as const;
export type OrderErrorKey = (typeof ORDER_ERRORS)[number] | "upload" | "not_allowed" | "offline" | "unknown";
export function orderError(error: { code?: string; message?: string }): OrderErrorKey {
  const text = error.message ?? "";
  return ORDER_ERRORS.find((key) => text.includes(key)) ?? (error.code === "42501" ? "not_allowed" : "unknown");
}
