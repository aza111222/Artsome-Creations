import { PREFERENCE_KEYS, writePreference } from "@/lib/preferences";
import type { Role } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";

/** Tells the database which role this session uses. The database refuses roles not assigned. */
export async function switchRole(role: Role) {
  const { error } = await createClient().rpc("set_active_role", { p_role: role });
  if (error) throw error;
  writePreference(PREFERENCE_KEYS.role, role);
}
