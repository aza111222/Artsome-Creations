"use client";

import Link from "next/link";
import { useState } from "react";
import { authMessage, type AuthMessage } from "@/lib/auth-errors";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { AuthPage, Notice } from "./auth-parts";

/**
 * Opened from an email link. The link is only used after a button press,
 * because some mail apps open links by themselves to scan them.
 */
export function ConfirmEmail({ tokenHash, type }: { tokenHash: string; type: "email" | "recovery" | null }) {
  const { t } = useLanguage();
  const [error, setError] = useState<AuthMessage | null>(tokenHash && type ? null : "linkInvalid");
  const [busy, setBusy] = useState(false);
  const a = t.account;
  const reset = type === "recovery";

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
    <AuthPage title={reset ? a.resetLinkTitle : a.confirmTitle}>
      <p className="text-muted">{reset ? a.resetLinkBody : a.confirmBody}</p>
      <Notice>{error ? t.authErrors[error] : null}</Notice>
      <button type="button" className="btn disabled:opacity-60" onClick={confirm} disabled={busy || !tokenHash || !type}>
        {busy ? t.login.working : reset ? a.continue : a.confirmButton}
      </button>
      <Link href="/login" className="btn-ghost">{t.login.back}</Link>
    </AuthPage>
  );
}
