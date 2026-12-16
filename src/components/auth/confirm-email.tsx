"use client";

import { KeyRound, MailCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authMessage, type AuthMessage } from "@/lib/auth-errors";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { AuthPage, BackToSignIn, Notice } from "./auth-parts";

/**
 * Opened from an email link. The link is only used after a button press,
 * because some mail apps open links by themselves to scan them.
 */
export function ConfirmEmail({ tokenHash, type }: { tokenHash: string; type: "email" | "recovery" | "invite" | "email_change" | null }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [error, setError] = useState<AuthMessage | null>(tokenHash && type ? null : "linkInvalid");
  const [busy, setBusy] = useState(false);
  const a = t.account;
  const invite = type === "invite";
  const reset = type === "recovery" || invite;

  async function confirm() {
    if (!type || busy) return;
    setBusy(true);
    try {
      const { error } = await createClient().auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) setError(authMessage(error));
      else return window.location.assign(reset ? "/auth/reset" : "/dashboard");
    } catch {
      setError("offline");
    }
    setBusy(false);
  }

  return (
    <AuthPage
      icon={reset ? KeyRound : MailCheck}
      title={invite ? a.inviteLinkTitle : reset ? a.resetLinkTitle : a.confirmTitle}
      intro={<p>{invite ? a.inviteLinkBody : reset ? a.resetLinkBody : a.confirmBody}</p>}
    >
      <Notice>{error ? t.authErrors[error] : null}</Notice>
      <button type="button" className="btn disabled:opacity-60" onClick={confirm} disabled={busy || !tokenHash || !type}>
        {busy ? t.login.working : reset ? a.continue : a.confirmButton}
      </button>
      <BackToSignIn onClick={() => router.push("/login")} />
    </AuthPage>
  );
}
