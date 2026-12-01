"use client";

import { UserX } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { signOut } from "@/lib/sign-out";
import { AuthPage } from "./auth-parts";

export function AccountBlocked({ reason }: { reason: "disabled" | "unavailable" }) {
  const { t } = useLanguage();
  const disabled = reason === "disabled";

  return (
    <AuthPage
      icon={UserX}
      title={disabled ? t.account.disabledTitle : t.account.unavailableTitle}
      intro={<p>{disabled ? t.account.disabledBody : t.account.unavailableBody}</p>}
    >
      <button type="button" className="btn" onClick={signOut}>{t.nav.signOut}</button>
    </AuthPage>
  );
}
