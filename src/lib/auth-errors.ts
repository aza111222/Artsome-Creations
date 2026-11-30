import type { Dictionary } from "@/lib/i18n/en";

export type AuthMessage = keyof Dictionary["authErrors"];

const BY_CODE: Record<string, AuthMessage> = {
  invalid_credentials: "wrongLogin",
  email_not_confirmed: "notConfirmed",
  weak_password: "weakPassword",
  same_password: "samePassword",
  otp_expired: "linkInvalid",
  session_not_found: "linkInvalid",
  over_email_send_rate_limit: "tooMany",
  over_request_rate_limit: "tooMany",
};

/** Turns a Supabase Auth error into a message we can show in either language. */
export function authMessage(error: { code?: string; name?: string }): AuthMessage {
  if (error.name === "AuthSessionMissingError") return "linkInvalid";
  if (error.name === "AuthRetryableFetchError") return "offline";
  return BY_CODE[error.code ?? ""] ?? "unknown";
}
