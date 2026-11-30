"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authMessage, type AuthMessage } from "@/lib/auth-errors";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { AuthPage, Field, Notice } from "./auth-parts";

export function NewPassword() {
  const { t } = useLanguage();
  const [error, setError] = useState<AuthMessage | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get("password"));
    setBusy(true);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) setError(authMessage(error));
      // Full page load on purpose: the server must re-read the session cookie.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      else return window.location.assign("/dashboard");
    } catch {
      setError("offline");
    }
    setBusy(false);
  }

  return (
    <AuthPage title={t.account.newPasswordTitle}>
      <form className="flex flex-col gap-4" onSubmit={save}>
        <Field
          label={t.account.newPassword}
          type="password"
          name="password"
          autoComplete="new-password"
          minLength={8}
          hint={t.login.passwordHint}
        />
        <Notice>{error ? t.authErrors[error] : null}</Notice>
        <button type="submit" className="btn disabled:opacity-60" disabled={busy}>
          {busy ? t.login.working : t.account.savePassword}
        </button>
      </form>
      <Link href="/login" className="btn-ghost">{t.login.back}</Link>
    </AuthPage>
  );
}
