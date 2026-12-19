import type { ChatBrief } from "@/lib/chat";

/** Same values as the `quotes.discount_reason` check in the database. */
export const DISCOUNT_REASONS = ["client_budget", "repeat_client", "big_order", "competitor", "other"] as const;
export type DiscountReason = (typeof DISCOUNT_REASONS)[number];

export type Unit = "second" | "each" | "minute";
export type QuoteStatus = "draft" | "needs_approval" | "rejected" | "sent" | "accepted" | "superseded";

/** One line as the Salesperson edits it. price null = the service's normal (From) price. */
export type Level = "simple" | "medium" | "hard";
/** An extra on a line: an add-on (the Owner's bundle with its own price) and how many; old quotes may hold a library step priced by hours. */
export type Extra = { addon_id: string; qty: number } | { task_id: string };
export type QuoteLine = { service: string; qty: number; price: number | null; difficulty?: Partial<Record<string, Level>>; extras?: Extra[] };

/** What the Salesperson needs to pick difficulty and extra steps (never hours or costs). */
export type Catalog = {
  tasks: { id: string; name: string; name_ur: string | null }[];
  /** The studio's add-ons with their price in the quote's currency, and the names of the steps each one covers. */
  addons: { id: string; name: string; name_ur: string | null; price: number; steps: { name: string; name_ur: string | null }[] }[];
  parts: Record<string, string[]>;
  examples: Record<string, Record<string, Record<Level, string>>>;
};
export const EMPTY_CATALOG: Catalog = { tasks: [], addons: [], parts: {}, examples: {} };

/** What preview_quote returns. Minimum prices never come back, only which services are below. */
export type Preview = {
  /** default = the price after any package step; list = the price before it. */
  lines: { sort: number; service: string; qty: number; price: number; default: number; final: number; list?: number; package_pct?: number; extras?: { task_id?: string; addon_id?: string; qty?: number; name: string; price: number }[]; parts?: { part: string; level: Level; amount: number }[] }[];
  default_total: number;
  list_total?: number;
  package_saving?: number;
  lines_total: number;
  final_total: number;
  discount: number;
  discount_pct: number;
  max_discount_pct: number;
  over_max: boolean;
  below_min: string[];
  rush_pct: number;
  rush_amount: number;
  client_total: number;
  work_hours: number;
  earliest: string;
  early: boolean;
};

export type SavedQuote = {
  id: string;
  version: number;
  status: QuoteStatus;
  target_total: number | null;
  client_total: number;
  rush: boolean;
  deadline: string | null;
  free_revisions: number;
  note_to_client: string | null;
  discount_reason: DiscountReason | null;
  decision_note: string | null;
  valid_until: string | null;
  /** Numbers the Sale Lead decides on (set when the Salesperson sends). */
  default_total?: number;
  final_total?: number;
  rush_amount?: number;
  discount_amount?: number;
  discount_pct?: number;
  earliest_date?: string | null;
  needs_owner?: boolean;
  currency?: "PKR" | "USD";
};
export const QUOTE_COLUMNS =
  "id, version, currency, status, target_total, client_total, rush, deadline, free_revisions, note_to_client, discount_reason, decision_note, valid_until, default_total, final_total, rush_amount, discount_amount, discount_pct, earliest_date, needs_owner";

/** How to deliver when the client wants it sooner than we can. */
export type DeliveryChoice = "earliest" | "rush" | "ask";

export const MAX_LINES = 20;
export const MAX_QTY = 100_000;

/** First lines of a new quote, from the confirmed brief at normal prices. */
export function linesFromBrief(brief: ChatBrief | null, units: Record<string, Unit>): QuoteLine[] {
  return (brief?.services ?? [])
    .filter((key) => key in units)
    .map((service) => ({
      service,
      qty:
        units[service] === "second"
          ? Math.max(brief?.length_seconds ?? 5, 1) * Math.max(brief?.characters ?? 1, 1)
          : units[service] === "minute"
            ? Math.max(Math.ceil((brief?.length_seconds ?? 60) / 60), 1)
            : Math.max(brief?.scenes ?? 1, 1),
      price: null,
    }));
}

/** Arguments for preview_quote / save_quote. */
export const linesArg = (lines: QuoteLine[]) =>
  lines.map((l) => ({
    service: l.service,
    qty: l.qty,
    ...(l.price === null ? {} : { price: l.price }),
    ...(l.difficulty && Object.keys(l.difficulty).length ? { difficulty: l.difficulty } : {}),
    ...(l.extras?.length ? { extras: l.extras } : {}),
  }));

/** The client's date is earlier than we can do. */
export const tooSoon = (wanted: string | null, earliest: string | null) => Boolean(wanted && earliest && wanted < earliest);

/**
 * The date we offer. The client's date when we can make it; otherwise the earliest date,
 * or the client's date with rush or with Sale Lead approval. A date in the past is never offered.
 */
export function deliveryDate(choice: DeliveryChoice | null, wanted: string | null, earliest: string | null, today: string): string | null {
  if (!wanted || wanted < today) return earliest;
  if (!tooSoon(wanted, earliest)) return wanted;
  // Too soon: the Salesperson has to choose.
  if (choice === null) return null;
  return choice === "earliest" ? earliest : wanted;
}

export const money = (n: number) =>
  `USD ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** "12 Jan" (no time zone shift: dates are plain days). */
export const shortDate = (day: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/**
 * Ways to fit the budget without a discount: fewer units of one line at the same price.
 * Best fit first. Only lines with whole quantities above 1.
 */
export function smallerIdeas(preview: Preview | null, budget: number | null, max = 3) {
  if (!preview || budget === null || preview.lines_total <= budget) return [];
  const gap = preview.lines_total - budget;
  const ideas: { index: number; service: string; from: number; to: number; total: number }[] = [];
  preview.lines.forEach((line, index) => {
    if (line.price <= 0 || !Number.isInteger(line.qty) || line.qty < 2) return;
    const drop = Math.ceil(round2(gap / line.price) - 1e-9);
    if (drop >= line.qty) return;
    ideas.push({ index, service: line.service, from: line.qty, to: line.qty - drop, total: round2(preview.lines_total - drop * line.price) });
  });
  return ideas.sort((a, b) => b.total - a.total).slice(0, max);
}

/** Checklist state; the first false item is the "Next:" line. */
export function checklist(input: {
  briefConfirmed: boolean;
  preview: Preview | null;
  lines: QuoteLine[];
  reason: DiscountReason | null;
  deadline: string | null;
}) {
  const p = input.preview;
  const items = Boolean(
    input.lines.length > 0 && p && p.below_min.length === 0 && (p.discount <= 0 || input.reason !== null),
  );
  return {
    brief: input.briefConfirmed,
    items: input.briefConfirmed && items,
    delivery: input.briefConfirmed && Boolean(input.deadline),
  };
}

/** Whether Send goes to the Sale Lead first (same rule as submit_quote). */
export const needsApproval = (p: Preview | null) => Boolean(p && (p.discount > 0 || p.early));

const QUOTE_ERRORS = [
  "below_minimum",
  "discount_reason_needed",
  "deadline_needed",
  "quote_locked",
  "brief_not_confirmed",
  "invalid_quote",
  "invalid_lines",
  "invalid_total",
  "quote_not_found",
  "lead_closed",
  "note_needed",
  "owner_must_approve",
  "quote_not_waiting",
  "extras_need_costs",
  "addon_no_price",
] as const;
export type QuoteErrorKey = (typeof QUOTE_ERRORS)[number] | "not_allowed" | "offline" | "unknown";

export function quoteError(error: { code?: string; message?: string }): QuoteErrorKey {
  const text = error.message ?? "";
  return QUOTE_ERRORS.find((key) => text.includes(key)) ?? (error.code === "42501" ? "not_allowed" : "unknown");
}

/** A whole number for seconds or pieces; price with up to two decimals. */
export function parseQty(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,6}$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= MAX_QTY ? n : null;
}
export function parsePrice(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n <= 100_000 ? n : null;
}
