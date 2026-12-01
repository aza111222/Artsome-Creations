"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountBlocked } from "@/components/auth/account-blocked";
import { useLanguage } from "@/lib/i18n";
import { PREFERENCE_KEYS } from "@/lib/preferences";
import { pickRole, type Role } from "@/lib/roles";
import { switchRole } from "@/lib/switch-role";

/** Shown for a moment after sign in, while the session gets its role. */
export function RoleSetup({ roles }: { roles: Role[] }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let lastUsed: string | null = null;
    try {
      lastUsed = window.localStorage.getItem(PREFERENCE_KEYS.role);
    } catch {
      // Storage is blocked: use the default role.
    }
    const role = pickRole(roles, lastUsed);
    if (!role) return;
    switchRole(role).then(
      () => router.refresh(),
      () => setFailed(true),
    );
  }, [roles, router]);

  if (failed) return <AccountBlocked reason="unavailable" />;
  return (
    <p role="status" className="flex min-h-dvh items-center justify-center text-muted">
      {t.login.working}
    </p>
  );
}
