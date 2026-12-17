import type { Dictionary } from "@/lib/i18n/en";
import type { Role } from "@/lib/roles";

export type UserRow = {
  id: string;
  display_name: string;
  email: string;
  status: "active" | "disabled";
  created_at: string;
  roles: Role[];
  last_sign_in_at: string | null;
};

export type UserFilter = "all" | "staff" | "clients" | "pending" | "off";

/** Never signed in yet. A turned off account is shown as Off, not as waiting. */
export const isInvitePending = (user: UserRow) => !user.last_sign_in_at && user.status === "active";

export function filterUsers(users: UserRow[], search: string, filter: UserFilter) {
  const text = search.trim().toLowerCase();
  return users.filter((user) => {
    const staff = user.roles.some((role) => role !== "client");
    const inFilter =
      filter === "all" ||
      (filter === "off"
        ? user.status === "disabled"
        : filter === "pending"
          ? isInvitePending(user)
          : filter === "staff"
            ? staff
            : !staff);
    return inFilter && `${user.display_name} ${user.email}`.toLowerCase().includes(text);
  });
}

type UserError = keyof Dictionary["users"]["errors"];

// The database functions raise these names.
const ERRORS: Record<string, UserError> = {
  last_owner: "lastOwner",
  owner_role_needs_owner: "ownerOnly",
  owner_account_needs_owner: "ownerOnly",
  roles_required: "rolesRequired",
  not_allowed: "notAllowed",
  user_not_found: "userMissing",
};

export const userError = (error: { message?: string }): UserError => ERRORS[error.message ?? ""] ?? "unknown";
