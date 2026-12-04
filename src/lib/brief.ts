import type { Dictionary } from "@/lib/i18n/en";

/** Same keys as the `service_types` table. The database re-checks them when a brief is sent. */
export const SERVICE_KEYS = [
  "frame_by_frame",
  "rigged_character",
  "gif",
  "stream_overlay",
  "static_emotes",
  "animated_emotes",
  "video_editing",
  "other",
] as const;
/** Built-in services. The Owner can add more; those keys come from the database. */
export type ServiceKey = string;

/** File types a client can ask for, per built-in service (the database has the same lists). */
export const OUTPUTS: Record<string, string[]> = {
  frame_by_frame: ["MP4 video", "GIF", "PNG sequence", "WebM with transparency"],
  rigged_character: ["MP4 video", "GIF", "WebM with transparency"],
  gif: ["GIF", "WebM", "MP4 video"],
  stream_overlay: ["WebM with transparency", "PNG pack", "MP4 video"],
  static_emotes: ["PNG at 112, 56 and 28 px"],
  animated_emotes: ["GIF at 112, 56 and 28 px", "APNG", "WebP"],
  video_editing: ["MP4 video"],
  other: [],
};

export const MAX_LINKS = 5;
export const STEPS = 4;

export type Draft = {
  services: ServiceKey[];
  projectName: string;
  overview: string;
  links: string[];
  length: string;
  scenes: string;
  characters: string;
  outputs: string[];
  wantedBy: string;
  budget: string;
  phone: string;
};

export const emptyDraft = (): Draft => ({
  services: [],
  projectName: "",
  overview: "",
  links: [""],
  length: "",
  scenes: "",
  characters: "",
  outputs: [],
  wantedBy: "",
  budget: "",
  phone: "",
});

/** Output choices for the services picked, without repeats, in a steady order. */
export function outputsFor(services: ServiceKey[], list?: { key: string; outputs: string[] }[] | null): string[] {
  const order = list ? list.map((s) => s.key) : [...SERVICE_KEYS];
  const outs = (key: string) => list?.find((s) => s.key === key)?.outputs ?? OUTPUTS[key] ?? [];
  return [...new Set(order.filter((key) => services.includes(key)).flatMap(outs))];
}

export type FieldError = keyof Dictionary["brief"]["errors"];
export type StepErrors = Partial<Record<"services" | "projectName" | "overview" | "link" | "length" | "scenes" | "characters" | "wantedBy" | "budget" | "phone", FieldError>>;

/** Empty is fine. Otherwise a whole number from 0 up to max. */
function wholeNumber(text: string, max: number, min = 0): number | null | "bad" {
  const value = text.trim();
  if (value === "") return null;
  if (!/^\d{1,9}$/.test(value)) return "bad";
  const n = Number(value);
  return n < min || n > max ? "bad" : n;
}

export function isWebLink(text: string) {
  return text.length <= 500 && !/\s/.test(text) && URL.canParse(text) && /^https?:$/.test(new URL(text).protocol);
}

export const filledLinks = (links: string[]) => links.map((link) => link.trim()).filter(Boolean);

/** Today as YYYY-MM-DD in the browser's own time zone. */
export function today(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Mistakes in one step. Empty object means the step is fine. */
export function stepErrors(step: number, draft: Draft, now = new Date()): StepErrors {
  const errors: StepErrors = {};
  if (step === 0 && draft.services.length === 0) errors.services = "services";
  if (step === 1) {
    if (draft.projectName.trim().length === 0 || draft.projectName.trim().length > 120) errors.projectName = "projectName";
    if (draft.overview.trim().length === 0 || draft.overview.trim().length > 4000) errors.overview = "overview";
    if (filledLinks(draft.links).length > MAX_LINKS || !filledLinks(draft.links).every(isWebLink)) errors.link = "link";
  }
  if (step === 2) {
    if (wholeNumber(draft.length, 36000, 1) === "bad") errors.length = "number";
    if (wholeNumber(draft.scenes, 200) === "bad") errors.scenes = "number";
    if (wholeNumber(draft.characters, 50) === "bad") errors.characters = "number";
    if (draft.wantedBy && (!/^\d{4}-\d{2}-\d{2}$/.test(draft.wantedBy) || draft.wantedBy < today(now))) errors.wantedBy = "wantedBy";
  }
  if (step === 3) {
    const budget = draft.budget.trim();
    if (budget && !(/^\d{1,7}(\.\d{1,2})?$/.test(budget))) errors.budget = "budget";
    if (draft.phone.trim() && !/^[0-9 +()-]{6,20}$/.test(draft.phone.trim())) errors.phone = "phone";
  }
  return errors;
}

export const hasErrors = (errors: StepErrors) => Object.keys(errors).length > 0;

const num = (text: string) => {
  const value = wholeNumber(text, Number.MAX_SAFE_INTEGER);
  return typeof value === "number" ? value : null;
};

/** Arguments for the database function `estimate_brief`. */
export function estimateArgs(draft: Draft) {
  return {
    p_services: draft.services,
    p_length: num(draft.length),
    p_scenes: num(draft.scenes),
    p_characters: num(draft.characters),
  };
}

/** Arguments for the database function `create_brief`. Outputs that no longer match a picked service are dropped. */
export function briefArgs(draft: Draft, signals: Record<string, unknown> | null = null) {
  const allowed = new Set(outputsFor(draft.services));
  const budget = draft.budget.trim();
  return {
    p_project_name: draft.projectName.trim(),
    p_overview: draft.overview.trim(),
    p_services: draft.services,
    p_length_seconds: num(draft.length),
    p_scenes: num(draft.scenes),
    p_characters: num(draft.characters),
    p_output_formats: draft.outputs.filter((output) => allowed.has(output)),
    p_wanted_by: draft.wantedBy || null,
    p_links: filledLinks(draft.links),
    p_budget_usd: budget ? Number(budget) : null,
    p_phone: draft.phone.trim() || null,
    p_signals: signals,
  };
}

// The database function raises these names.
const SEND_ERRORS: Record<string, FieldError> = {
  duplicate_brief: "duplicate",
  invalid_brief: "invalid",
  invalid_services: "invalid",
  invalid_link: "invalid",
  not_allowed: "notAllowed",
};

export const sendError = (error: { message?: string }): FieldError => SEND_ERRORS[error.message ?? ""] ?? "unknown";

/** The starting price, "USD 180" or "Rs 6,000", or null when the answer is empty. The high end is no longer shown. */
export function formatEstimate(low: number, _high?: number, currency: "PKR" | "USD" = "USD") {
  if (!(low > 0)) return null;
  return `${currency === "PKR" ? "Rs" : "USD"} ${low.toLocaleString("en-US")}`;
}
