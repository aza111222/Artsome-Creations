import type { Role } from "@/lib/roles";

export type Access = { status: string; role: string | null; roles: string[] };

/** True when what the database says no longer matches what the screen was built with. */
export function accessChanged(shown: { role: Role; roles: Role[] }, now: Access) {
  return (
    now.status !== "active" ||
    now.role !== shown.role ||
    now.roles.length !== shown.roles.length ||
    shown.roles.some((role) => !now.roles.includes(role))
  );
}
