import type { Dictionary } from "@/lib/i18n/en";

export type Details = { phone: string | null; address: string | null; city: string | null; country: string | null };

export const NO_DETAILS: Details = { phone: null, address: null, city: null, country: null };

type ProfileError = keyof Dictionary["profile"]["errors"];

// The database function raises these names.
const ERRORS: Record<string, ProfileError> = {
  name_required: "nameRequired",
  phone_invalid: "phoneInvalid",
  not_allowed: "notAllowed",
  user_not_found: "notAllowed",
};

export const profileError = (error: { message?: string }): ProfileError => ERRORS[error.message ?? ""] ?? "unknown";

/** Two letters for the photo placeholder. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")).toUpperCase();
}
