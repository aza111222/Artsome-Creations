import { isRole, type Role } from "@/lib/roles";

export type InviteInput = { email: string; name: string; roles: Role[] };
export type InviteError = "emailInvalid" | "nameRequired" | "rolesRequired" | "emailTaken" | "notSetUp" | "notAllowed" | "ownerOnly" | "rolesNotSaved" | "unknown";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks what the form sent. The database and the route still check who is asking. */
export function parseInvite(body: unknown): { ok: true; value: InviteInput } | { ok: false; error: InviteError } {
  const raw = (body ?? {}) as Record<string, unknown>;
  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
  const roles = Array.isArray(raw.roles) ? [...new Set(raw.roles.filter(isRole))] : [];
  if (!EMAIL.test(email) || email.length > 254) return { ok: false, error: "emailInvalid" };
  if (!name) return { ok: false, error: "nameRequired" };
  if (roles.length === 0) return { ok: false, error: "rolesRequired" };
  return { ok: true, value: { email, name, roles } };
}
