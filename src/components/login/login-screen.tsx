"use client";

import { useState, type FormEvent } from "react";
import { AuthPage, BackToSignIn, Field, Notice } from "@/components/auth/auth-parts";
import { CheckEmail } from "@/components/auth/check-email";
import { KeyRound } from "lucide-react";
import { Logo } from "@/components/logo";
import { PreferenceControls } from "@/components/preference-controls";
import { authMessage, type AuthMessage } from "@/lib/auth-errors";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { BouncingBall } from "./bouncing-ball";

type View = "signIn" | "signUp" | "forgot" | "quote";
type Message =
  | { from: "login"; key: "googleLater" | "quoteNotReady" | "notConfigured" }
  | { from: "authErrors"; key: AuthMessage }
  | null;

export function LoginScreen() {
  const { t } = useLanguage();
  const [view, setView] = useState<View>("signIn");
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ email: string; kind: "signup" | "reset" } | null>(null);
  const l = t.login;

  function show(next: View) {
    setView(next);
    setSent(null);
    setMessage(null);
  }

  /** Reads the form, runs one auth request and shows its result. */
  async function run(event: FormEvent<HTMLFormElement>, action: (value: (name: string) => string) => Promise<Message>) {
    event.preventDefault();
    if (busy) return;
    if (!isSupabaseConfigured) return setMessage({ from: "login", key: "notConfigured" });

    const form = new FormData(event.currentTarget);
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await action((name) => String(form.get(name) ?? "")));
    } catch {
      setMessage({ from: "authErrors", key: "offline" });
    } finally {
      setBusy(false);
    }
  }

  const failed = (error: { code?: string; name?: string }): Message => ({ from: "authErrors", key: authMessage(error) });

  const signIn = (event: FormEvent<HTMLFormElement>) =>
    run(event, async (value) => {
      const { error } = await createClient().auth.signInWithPassword({ email: value("email"), password: value("password") });
      if (error) return failed(error);
      // A full page load, so the server sees the new session cookie.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dashboard");
      return null;
    });

  const signUp = (event: FormEvent<HTMLFormElement>) =>
    run(event, async (value) => {
      const { error } = await createClient().auth.signUp({
        email: value("email"),
        password: value("password"),
        options: { data: { full_name: value("name").trim() } },
      });
      // The same answer for new and existing emails, so nobody can probe who has an account.
      if (error) return failed(error);
      setSent({ email: value("email"), kind: "signup" });
      return null;
    });

  const sendReset = (event: FormEvent<HTMLFormElement>) =>
    run(event, async (value) => {
      const { error } = await createClient().auth.resetPasswordForEmail(value("email"));
      if (error) return failed(error);
      setSent({ email: value("email"), kind: "reset" });
      return null;
    });

  const notice = (
    <Notice>{message ? (message.from === "login" ? l[message.key] : t.authErrors[message.key]) : null}</Notice>
  );
  const submit = (label: string) => (
    <button type="submit" className="btn disabled:opacity-60" disabled={busy}>
      {busy ? l.working : label}
    </button>
  );
  const back = (
    <button type="button" className="btn-ghost" onClick={() => show("signIn")}>{l.back}</button>
  );
  const formClass = "enter flex w-full max-w-[380px] flex-col gap-4";

  // Password reset and "check your email" each get a screen of their own.
  if (sent) return <CheckEmail {...sent} onBack={() => show("signIn")} />;

  if (view === "forgot") {
    return (
      <AuthPage icon={KeyRound} title={l.resetTitle} intro={<p>{l.resetIntro}</p>}>
        <form className="flex flex-col gap-4" onSubmit={sendReset}>
          <Field label={l.email} type="email" name="email" autoComplete="email" spellCheck={false} placeholder={l.emailHint} />
          {notice}
          {submit(l.resetSend)}
        </form>
        <BackToSignIn onClick={() => show("signIn")} />
      </AuthPage>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col lg:flex-row">
      <section className="flex flex-col justify-between gap-8 border-b border-line bg-card px-6 pt-20 pb-6 lg:flex-[1_1_55%] lg:border-r lg:border-b-0 lg:p-14">
        <Logo width={240} />
        <div className="flex max-w-[520px] flex-col gap-5">
          <h1 className="text-3xl lg:text-[44px]">{l.headline}</h1>
          <p className="text-lg text-muted">{l.intro}</p>
          <div className="hidden sm:block">
            <BouncingBall label={l.artLabel} />
          </div>
        </div>
        <p className="hidden text-muted lg:block">{l.services}</p>
      </section>

      <main className="flex flex-col gap-6 p-6 lg:flex-[1_1_45%]">
        {/* Top of the page on small screens, top of the form column on large ones. */}
        <div className="absolute top-4 right-4 flex justify-end lg:static">
          <PreferenceControls />
        </div>
        <div className="flex flex-1 items-center justify-center">
          {view === "signIn" ? (
            <div key="signIn" className={formClass}>
              <h2 className="text-[28px]">{l.signIn}</h2>
              <form className="flex flex-col gap-4" onSubmit={signIn}>
                <Field label={l.email} type="email" name="email" autoComplete="email" spellCheck={false} placeholder={l.emailHint} />
                <Field label={l.password} type="password" name="password" autoComplete="current-password" />
                {submit(l.signIn)}
              </form>
              <button type="button" className="btn-ghost" onClick={() => setMessage({ from: "login", key: "googleLater" })}>
                {l.google}
              </button>
              <button type="button" className="min-h-11 font-semibold text-accent" onClick={() => show("forgot")}>
                {l.forgot}
              </button>
              {notice}
              <div className="flex flex-col gap-2.5 border-t border-line pt-4">
                <p className="text-center text-muted">{l.newClient}</p>
                <button type="button" className="btn-ghost" onClick={() => show("signUp")}>{l.createAccount}</button>
                <button type="button" className="min-h-11 font-semibold text-accent" onClick={() => show("quote")}>{l.quote}</button>
              </div>
            </div>
          ) : null}

          {view === "signUp" ? (
            <form key="signUp" className={formClass} onSubmit={signUp}>
              <h2 className="text-[28px]">{l.createAccount}</h2>
              <Field label={l.name} name="name" autoComplete="name" maxLength={80} pattern=".*\S.*" />
              <Field label={l.email} type="email" name="email" autoComplete="email" spellCheck={false} />
              <Field label={l.password} type="password" name="password" autoComplete="new-password" minLength={8} hint={l.passwordHint} />
              {notice}
              {submit(l.createAccount)}
              {back}
            </form>
          ) : null}

          {view === "quote" ? (
            <form
              key="quote"
              className={formClass}
              // Not connected yet (task 6). Say so instead of pretending to send.
              onSubmit={(event) => {
                event.preventDefault();
                setMessage({ from: "login", key: "quoteNotReady" });
              }}
            >
              <h2 className="text-[28px]">{l.quote}</h2>
              <p className="text-muted">{l.quoteIntro}</p>
              <Field label={l.name} name="name" autoComplete="name" />
              <Field label={l.email} type="email" name="email" autoComplete="email" />
              <label className="flex flex-col gap-1.5 font-semibold">
                {l.need}
                <textarea className="field resize-y py-3 font-normal" name="need" rows={4} required />
              </label>
              {notice}
              <button type="submit" className="btn">{l.send}</button>
              {back}
            </form>
          ) : null}
        </div>
      </main>
    </div>
  );
}
