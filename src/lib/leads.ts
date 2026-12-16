import type { Dictionary } from "@/lib/i18n/en";

export const STAGES = ["new", "contacted", "interested", "invited", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];

export const LEAD_SOURCES = ["direct", "linkedin", "reddit", "email", "other_platform"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

/** What the page asks the database for. Row level security decides which leads come back. */
export const LEAD_COLUMNS =
  "id, contact_name, contact_email, contact_phone, source, lead_source, lead_note, currency, region_request, region_request_note, region_decision_note, stage, stage_changed_at, lost_reason, next_step, next_step_at, respond_by, created_at, lead_briefs(project_name, services, length_seconds, wanted_by, budget_usd, estimate_low, estimate_high), quotes(status)";

type BriefRow = {
  project_name: string;
  services: string[];
  length_seconds: number | null;
  wanted_by: string | null;
  budget_usd: number | null;
  estimate_low: number | null;
  estimate_high: number | null;
};

export type LeadRow = {
  id: string;
  contact_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  source: "brief" | "quote_request" | "chat" | "invite" | "manual";
  /** Where the lead came from (set on leads added by hand). */
  lead_source?: LeadSource | null;
  lead_note?: string | null;
  /** Price list: PKR for Pakistan, USD for the rest. */
  currency?: "PKR" | "USD";
  /** A Salesperson asked for the other price list; the Sale Lead or Owner answers. */
  region_request?: "PKR" | "USD" | null;
  region_request_note?: string | null;
  region_decision_note?: string | null;
  stage: Stage;
  stage_changed_at: string;
  lost_reason: string | null;
  next_step: string | null;
  next_step_at: string | null;
  respond_by: string | null;
  created_at: string;
  lead_briefs: BriefRow | BriefRow[] | null;
  quotes?: { status: string }[] | null;
};

/** approval: a quote, or a request for the other price list, waits for the Sale Lead. The page keeps it only for people who decide (Sale Lead, Owner). */
export type Lead = Omit<LeadRow, "lead_briefs" | "quotes"> & { brief: BriefRow | null; approval: boolean };

export const normalize = (row: LeadRow): Lead => {
  const { lead_briefs, quotes, ...rest } = row;
  return {
    ...rest,
    brief: Array.isArray(lead_briefs) ? (lead_briefs[0] ?? null) : lead_briefs,
    approval: (quotes ?? []).some((q) => q.status === "needs_approval") || Boolean(rest.region_request),
  };
};

/** Who started the lead: the team added it by hand, or the client came through the app. */
export const ORIGINS = ["all", "team", "client"] as const;
export type Origin = (typeof ORIGINS)[number];
export const originOf = (lead: Lead): "team" | "client" => (lead.source === "manual" ? "team" : "client");
export const inOrigin = (lead: Lead, origin: Origin) => origin === "all" || originOf(lead) === origin;

export const isOpen = (lead: Lead) => lead.stage !== "won" && lead.stage !== "lost";

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** A lead needs the Salesperson when it is new, past its reply time, or a follow up is due. */
export function needsMe(lead: Lead, now: number): boolean {
  if (!isOpen(lead)) return false;
  if (lead.approval || lead.stage === "new") return true;
  if (lead.respond_by && Date.parse(lead.respond_by) < now) return true;
  return Boolean(lead.next_step_at && Date.parse(lead.next_step_at) <= now + DAY);
}

export const TABS = ["needs_me", "all", "new", "contacted", "interested", "invited", "won", "lost"] as const;
export type Tab = (typeof TABS)[number];

export const inTab = (lead: Lead, tab: Tab, now: number) =>
  tab === "all" ? true : tab === "needs_me" ? needsMe(lead, now) : lead.stage === tab;

export const countTab = (leads: Lead[], tab: Tab, now: number) => leads.filter((lead) => inTab(lead, tab, now)).length;

/** Most urgent first: needs me, then the oldest reply time, then newest. */
export function sortLeads(leads: Lead[], now: number): Lead[] {
  const rank = (lead: Lead) => (needsMe(lead, now) ? 0 : isOpen(lead) ? 1 : 2);
  return [...leads].sort(
    (a, b) => rank(a) - rank(b) || Date.parse(a.respond_by ?? a.created_at) - Date.parse(b.respond_by ?? b.created_at),
  );
}

export const filterLeads = (leads: Lead[], query: string): Lead[] => {
  const q = query.trim().toLowerCase();
  if (!q) return leads;
  return leads.filter((lead) => [lead.contact_name, lead.brief?.project_name ?? "", lead.contact_email ?? ""].some((text) => text.toLowerCase().includes(q)));
};

export const daysIn = (lead: Lead, now: number) => Math.max(0, Math.floor((now - Date.parse(lead.stage_changed_at)) / DAY));

/** The brief asks for less than the estimate says it costs. Only staff see this. */
export const belowEstimate = (lead: Lead) =>
  Boolean(lead.brief?.budget_usd && lead.brief.estimate_low && lead.brief.budget_usd < lead.brief.estimate_low);

export type NextStep = { kind: "approval" } | { kind: "reply"; hours: number } | { kind: "late" } | { kind: "follow"; when: string; note: string | null; due: boolean } | { kind: "none" };

export function nextStep(lead: Lead, now: number): NextStep {
  if (!isOpen(lead)) return { kind: "none" };
  if (lead.approval) return { kind: "approval" };
  if (lead.next_step_at) return { kind: "follow", when: lead.next_step_at, note: lead.next_step, due: Date.parse(lead.next_step_at) <= now + DAY };
  if (lead.respond_by) {
    const left = Date.parse(lead.respond_by) - now;
    return left < 0 ? { kind: "late" } : { kind: "reply", hours: Math.max(1, Math.ceil(left / HOUR)) };
  }
  return { kind: "none" };
}

export const isUrgent = (step: NextStep) => step.kind === "approval" || step.kind === "late" || (step.kind === "follow" && step.due) || (step.kind === "reply" && step.hours <= 6);

export const shortDate = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso));

export const money = (n: number, currency: "PKR" | "USD" = "USD") => `${currency === "PKR" ? "Rs" : "USD"} ${n.toLocaleString("en-US")}`;
/** The starting price of a brief (one price per service now; the high end is not shown). */
export const range = (low: number | null, _high: number | null, currency: "PKR" | "USD" = "USD") =>
  low == null ? null : money(low, currency);

type Errors = Dictionary["leads"]["errors"];
export const actionError = (error: { code?: string; message?: string }): keyof Errors => {
  const text = error.message ?? "";
  if (text.includes("lead_closed")) return "closed";
  if (text.includes("lead_not_found")) return "gone";
  if (text.includes("invalid_follow_up")) return "followUp";
  if (text.includes("invalid_lead")) return "invalidLead";
  if (text.includes("not_allowed") || error.code === "42501") return "notAllowed";
  return "unknown";
};
