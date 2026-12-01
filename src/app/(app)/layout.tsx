import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AccessGuard } from "@/components/access-guard";
import { AccountBlocked } from "@/components/auth/account-blocked";
import { CurrentUserProvider } from "@/components/current-user";
import { RoleSetup } from "@/components/role-setup";
import { AppShell } from "@/components/shell/app-shell";
import { isRole, ROLES } from "@/lib/roles";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

// Depends on who is signed in, so it is never built ahead of time.
export const dynamic = "force-dynamic";

export default async function SignedInLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured) redirect("/login");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  const id = auth.claims.sub;

  const [{ data: profile }, { data: assigned }, { data: session }] = await Promise.all([
    supabase.from("profiles").select("display_name, status").eq("id", id).maybeSingle(),
    supabase.from("user_roles").select("role_key").eq("user_id", id),
    // Row level security returns only this sign-in session's row.
    supabase.from("session_roles").select("role_key").eq("user_id", id).maybeSingle(),
  ]);

  // Not a redirect: the login page would send a signed-in person straight back here.
  if (!profile) return <AccountBlocked reason="unavailable" />;
  if (profile.status !== "active") return <AccountBlocked reason="disabled" />;

  const keys = new Set(assigned?.map((row) => row.role_key));
  const roles = ROLES.filter((role) => keys.has(role));
  if (roles.length === 0) return <AccountBlocked reason="unavailable" />;

  // A new session (or one whose role was removed) has to choose a role first.
  const role = session?.role_key;
  if (!isRole(role) || !roles.includes(role)) return <RoleSetup roles={roles} />;

  return (
    <CurrentUserProvider user={{ id, name: profile.display_name, role, roles }}>
      <AccessGuard />
      <AppShell role={role}>{children}</AppShell>
    </CurrentUserProvider>
  );
}
