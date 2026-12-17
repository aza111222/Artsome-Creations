import { getCloudflareContext } from "@opennextjs/cloudflare";

/** The secret lives only on the server (Cloudflare secret). It is never sent to the browser. */
export function serviceKey() {
  try {
    const fromEnv = (getCloudflareContext().env as Record<string, unknown>).SUPABASE_SERVICE_ROLE_KEY;
    if (typeof fromEnv === "string" && fromEnv) return fromEnv;
  } catch {
    // Not on Cloudflare (local dev).
  }
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}
