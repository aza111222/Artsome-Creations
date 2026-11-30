"use client";

import { useLanguage } from "@/lib/i18n";
import { signOut } from "@/lib/sign-out";
import { AuthPage } from "./auth-parts";

export function AccountBlocked({ reason }: { reason: "disabled" | "unavailable" }) {
  const { t } = useLanguage();
  const disabled = reason === "disabled";

  return (
    <AuthPage title={disabled ? t.account.disabledTitle : t.account.unavailableTitle}>
      <p className="text-muted">{disabled ? t.account.disabledBody : t.account.unavailableBody}</p>
      <button type="button" className="btn" onClick={signOut}>{t.nav.signOut}</button>
    </AuthPage>
  );
}
