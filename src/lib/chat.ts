import type { Dictionary } from "@/lib/i18n/en";

export type MessageKind =
  | "text"
  | "brief_sent"
  | "brief_confirmed"
  | "brief_changes"
  | "quote_sent"
  | "quote_accepted"
  | "advance_sent"
  | "advance_received"
  | "advance_rejected"
  | "project_started"
  | "pm_joined";
export type Message = { id: number; lead_id: string; sender_id: string | null; kind: MessageKind; body: string; created_at: string };
export type BriefItem = { id: number; message_id: number | null; body: string };
export type BriefStatus = "draft" | "sent" | "changes_requested" | "confirmed";
export type ChatBrief = {
  project_name: string;
  overview: string;
  services: string[];
  length_seconds: number | null;
  scenes: number | null;
  characters: number | null;
  wanted_by: string | null;
  links: string[];
  output_formats?: string[];
  budget_usd: number | null;
  estimate_low: number | null;
  estimate_high: number | null;
  status: BriefStatus;
  change_note: string | null;
};

export const MESSAGE_COLUMNS = "id, lead_id, sender_id, kind, body, created_at";
export const BRIEF_COLUMNS =
  "project_name, overview, services, length_seconds, scenes, characters, wanted_by, links, output_formats, budget_usd, estimate_low, estimate_high, status, change_note";
export const MAX_MESSAGE = 4000;

/** Adds new lines without doubles and keeps them in order. */
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/** Stepper position: 0 draft, 1 sent, 2 confirmed, 3 with Sale Lead (lead won). */
export function briefStep(status: BriefStatus | null, won: boolean): number {
  // Won means the advance came in and the project started: every step is done.
  if (won) return 4;
  if (status === "confirmed") return 2;
  if (status === "sent") return 1;
  return 0;
}

/** The brief has what the client needs to say yes. */
export const briefComplete = (b: ChatBrief | null) =>
  Boolean(b && b.project_name.trim() && b.overview.trim() && b.services.length > 0);

export const canEditBrief = (b: ChatBrief | null) => !b || b.status === "draft" || b.status === "changes_requested";

export type BriefForm = { projectName: string; overview: string; services: string[]; length: string; scenes: string; characters: string; wantedBy: string; budget: string; outputs: string[] };

export const formFrom = (b: ChatBrief | null): BriefForm => ({
  projectName: b?.project_name ?? "",
  overview: b?.overview ?? "",
  services: b?.services ?? [],
  length: b?.length_seconds?.toString() ?? "",
  scenes: b?.scenes?.toString() ?? "",
  characters: b?.characters?.toString() ?? "",
  wantedBy: b?.wanted_by ?? "",
  budget: b?.budget_usd?.toString() ?? "",
  outputs: b?.output_formats ?? [],
});

const whole = (text: string) => {
  const t = text.trim();
  return t === "" ? null : /^\d{1,5}$/.test(t) ? Number(t) : NaN;
};

/** Numbers must be whole and small; budget may have cents. Returns the bad field or the call arguments. */
export function briefArgs(lead: string, f: BriefForm) {
  const length = whole(f.length);
  const scenes = whole(f.scenes);
  const characters = whole(f.characters);
  const budget = f.budget.trim() === "" ? null : /^\d{1,7}(\.\d{1,2})?$/.test(f.budget.trim()) ? Number(f.budget.trim()) : NaN;
  if ([length, scenes, characters, budget].some((n) => Number.isNaN(n))) return null;
  return {
    p_lead: lead,
    p_project_name: f.projectName.trim(),
    p_overview: f.overview.trim(),
    p_services: f.services,
    p_length_seconds: length,
    p_scenes: scenes,
    p_characters: characters,
    p_wanted_by: f.wantedBy || null,
    p_budget_usd: budget,
    p_output_formats: f.outputs,
  };
}

type Errors = Dictionary["chat"]["errors"];
export function chatError(error: { code?: string; message?: string }): keyof Errors {
  const text = error.message ?? "";
  const known: (keyof Errors)[] = ["brief_locked", "brief_incomplete", "brief_not_sent", "lead_closed", "no_client_account", "invalid_note", "chat_open", "invalid_brief", "lead_not_found"];
  return known.find((key) => text.includes(key)) ?? (error.code === "42501" ? "not_allowed" : "unknown");
}
