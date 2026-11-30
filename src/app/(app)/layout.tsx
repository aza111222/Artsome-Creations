import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AccountBlocked } from "@/components/auth/account-blocked";
import { CurrentUserProvider } from "@/components/current-user";
import { AppShell } from "@/components/shell/app-shell";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

// Depends on who is signed in, so it is never built ahead of time.
export const dynamic = "force-dynamic";

export default async function SignedInLayout({ children }: { children: ReactNode }) {
  if (!isSupabaseConfigured) redirect("/login");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, status")
    .eq("id", auth.claims.sub)
    .maybeSingle();

  // Not a redirect: the login page would send a signed-in person straight back here.
  if (!profile) return <AccountBlocked reason="unavailable" />;
  if (profile.status !== "active") return <AccountBlocked reason="disabled" />;

  // Only the client pages exist so far. The active role and role switch come next (task 4d).
  return (
    <CurrentUserProvider user={{ name: profile.display_name }}>
      <AppShell role="client">{children}</AppShell>
    </CurrentUserProvider>
  );
}
