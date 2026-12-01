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
  const [visible, setVisible] = useState(false);
  const type = visible ? "text" : "password";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    // Caught here, before anything is sent. What was typed stays in the boxes.
    if (password !== form.get("confirm")) return setError("mismatch");
    setError(null);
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
      <form
        className="flex flex-col gap-4"
        onSubmit={save}
        // The "do not match" message goes away as soon as the person edits either box.
        onInput={() => setError((current) => (current === "mismatch" ? null : current))}
      >
        <Field
          label={t.account.newPassword}
          type={type}
          name="password"
          autoComplete="new-password"
          spellCheck={false}
          minLength={8}
          hint={t.login.passwordHint}
        />
        <Field
          label={t.account.confirmPassword}
          type={type}
          name="confirm"
          autoComplete="new-password"
          spellCheck={false}
          aria-invalid={error === "mismatch"}
        />
        <label className="flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            className="size-[18px] accent-btn"
            checked={visible}
            onChange={(event) => setVisible(event.target.checked)}
          />
          {t.account.showPassword}
        </label>
        <Notice>{error ? t.authErrors[error] : null}</Notice>
        <button type="submit" className="btn disabled:opacity-60" disabled={busy}>
          {busy ? t.login.working : t.account.savePassword}
        </button>
      </form>
      <Link href="/login" className="btn-ghost">{t.login.back}</Link>
    </AuthPage>
  );
}
