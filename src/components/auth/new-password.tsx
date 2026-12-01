"use client";

import { Check, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { authMessage, type AuthMessage } from "@/lib/auth-errors";
import { useLanguage } from "@/lib/i18n";
import { signOut } from "@/lib/sign-out";
import { createClient } from "@/lib/supabase/client";
import { AuthPage, BackToSignIn, Field, Notice } from "./auth-parts";

export function NewPassword() {
  const { t } = useLanguage();
  const [error, setError] = useState<AuthMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [saved, setSaved] = useState(false);
  const type = visible ? "text" : "password";
  const a = t.account;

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
      else setSaved(true);
    } catch {
      setError("offline");
    }
    setBusy(false);
  }

  if (saved) {
    return (
      <AuthPage key="saved" icon={Check} title={a.savedTitle} intro={<p role="status">{a.savedBody}</p>}>
        {/* The person is already signed in. A full page load lets the server see the session. */}
        {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
        <button type="button" className="btn" autoFocus onClick={() => window.location.assign("/dashboard")}>
          {a.openDashboard}
        </button>
      </AuthPage>
    );
  }

  return (
    <AuthPage key="form" icon={Lock} title={a.newPasswordTitle} intro={<p>{a.newPasswordIntro}</p>}>
      <form
        className="flex flex-col gap-4"
        onSubmit={save}
        // The "do not match" message goes away as soon as the person edits either box.
        onInput={() => setError((current) => (current === "mismatch" ? null : current))}
      >
        <Field
          label={a.newPassword}
          type={type}
          name="password"
          autoComplete="new-password"
          spellCheck={false}
          minLength={8}
          hint={t.login.passwordHint}
        />
        <Field
          label={a.confirmPassword}
          type={type}
          name="confirm"
          autoComplete="new-password"
          spellCheck={false}
          aria-invalid={error === "mismatch"}
        />
        <label className="flex min-h-11 items-center gap-2.5">
          <input type="checkbox" className="size-[18px] accent-btn" checked={visible} onChange={(event) => setVisible(event.target.checked)} />
          {a.showPassword}
        </label>
        <Notice>{error ? t.authErrors[error] : null}</Notice>
        <button type="submit" className="btn disabled:opacity-60" disabled={busy}>
          {busy ? t.login.working : a.savePassword}
        </button>
      </form>
      {/* The email link already signed them in, so going back means signing out. */}
      <BackToSignIn onClick={signOut} />
    </AuthPage>
  );
}
