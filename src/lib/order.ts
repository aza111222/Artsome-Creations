/** What order_status() returns. Clients and sales staff read it; the PM never does. */
export type OrderStatus = "awaiting_advance" | "checking" | "advance_rejected" | "started";
export type OrderData = {
  id: string;
  code: string;
  status: OrderStatus;
  total: number;
  advance_pct: number;
  advance_amount: number;
  started_at: string | null;
  pm_name: string | null;
  bank: { title: string; bank: string; iban: string } | null;
  payment: { id: string; status: "submitted" | "received" | "rejected"; note: string | null; proof_path: string; submitted_at: string } | null;
};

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

const ORDER_ERRORS = ["order_not_found", "order_started", "invalid_file", "quote_not_open", "quote_expired", "lead_closed", "quote_not_found"] as const;
export type OrderErrorKey = (typeof ORDER_ERRORS)[number] | "upload" | "not_allowed" | "offline" | "unknown";
export function orderError(error: { code?: string; message?: string }): OrderErrorKey {
  const text = error.message ?? "";
  return ORDER_ERRORS.find((key) => text.includes(key)) ?? (error.code === "42501" ? "not_allowed" : "unknown");
}
