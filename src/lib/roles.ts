/** Same keys as the `roles` table. Listed in the order the app shows them. */
export const ROLES = [
  "client",
  "salesperson",
  "sales_lead",
  "pm",
  "artist",
  "accountant",
  "hr",
  "admin",
  "owner",
] as const;

export type Role = (typeof ROLES)[number];

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

/** First choice when a new session has several roles: the one with the most work to oversee. */
const DEFAULT_ORDER: Role[] = ["owner", "admin", "sales_lead", "pm", "salesperson", "accountant", "hr", "artist", "client"];

/** The role used last time on this device if still allowed, otherwise a staff role before client. */
export function pickRole(assigned: Role[], lastUsed: string | null): Role | undefined {
  return assigned.find((role) => role === lastUsed) ?? DEFAULT_ORDER.find((role) => assigned.includes(role));
}

export const canManageUsers = (role: Role) => role === "owner" || role === "admin";
