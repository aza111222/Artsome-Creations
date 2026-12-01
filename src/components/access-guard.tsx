"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCurrentUser } from "@/components/current-user";
import { accessChanged } from "@/lib/access-changed";
import { createClient } from "@/lib/supabase/client";

/** How often an open, idle screen asks again. */
const EVERY_MS = 30_000;

/**
 * Page changes inside the app do not re-run the server check in the layout. So on every page change,
 * on returning to the tab and every 30 seconds, ask whether this person's access is still the same.
 * If not, reload from the server, which shows the right screen. The database blocks data either way.
 */
export function AccessGuard() {
  const router = useRouter();
  const pathname = usePathname();
  const { id, role, roles } = useCurrentUser();

  useEffect(() => {
    let stopped = false;

    async function check() {
      if (document.visibilityState !== "visible") return;
      const supabase = createClient();
      const [profile, assigned, session] = await Promise.all([
        supabase.from("profiles").select("status").eq("id", id).maybeSingle(),
        supabase.from("user_roles").select("role_key").eq("user_id", id),
        supabase.from("session_roles").select("role_key").eq("user_id", id).maybeSingle(),
      ]);
      // No answer (offline, server busy) is not a change. The next check tries again.
      if (stopped || profile.error || assigned.error || session.error || !profile.data) return;
      const now = {
        status: profile.data.status,
        role: session.data?.role_key ?? null,
        roles: assigned.data.map((row) => row.role_key),
      };
      if (accessChanged({ role, roles }, now)) router.refresh();
    }

    const run = () => void check().catch(() => {});
    run();
    const timer = setInterval(run, EVERY_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [pathname, id, role, roles, router]);

  return null;
}
