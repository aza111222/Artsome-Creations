"use client";

import { Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { authMessage, type AuthMessage } from "@/lib/auth-errors";
import { useLanguage } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { AuthPage, BackToSignIn, Notice } from "./auth-parts";

/** Seconds to wait before another email can be asked for. */
const WAIT = 60;

export function CheckEmail({ email, kind, onBack }: { email: string; kind: "signup" | "reset"; onBack: () => void }) {
  const { t } = useLanguage();
  const [left, setLeft] = useState(WAIT);
  const [message, setMessage] = useState<"sentAgain" | AuthMessage | null>(null);
  const c = t.checkEmail;
  const isGmail = /@(gmail|googlemail)\.com$/i.test(email);

  useEffect(() => {
    if (left === 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  async function resend() {
    setLeft(WAIT);
    setMessage(null);
    try {
      const { auth } = createClient();
      const { error } =
        kind === "signup" ? await auth.resend({ type: "signup", email }) : await auth.resetPasswordForEmail(email);
      setMessage(error ? authMessage(error) : "sentAgain");
    } catch {
      setMessage("offline");
    }
  }

  return (
    <AuthPage
      icon={Mail}
      title={c.title}
      intro={
        <>
          <p>{kind === "signup" ? c.signupBody : c.resetBody}</p>
          <p className="font-semibold text-text">{email}</p>
          {kind === "signup" ? <p className="mt-3 text-sm">{c.alreadyHint}</p> : null}
        </>
      }
    >
      {isGmail ? (
        <a className="btn" href="https://mail.google.com/" target="_blank" rel="noreferrer">{c.openGmail}</a>
      ) : null}
      <p className="text-muted">
        {c.noEmail}{" "}
        <button type="button" className="min-h-11 font-semibold text-accent disabled:font-normal disabled:text-muted" onClick={resend} disabled={left > 0}>
          {left > 0 ? `${c.resendIn} ${left}s` : c.resend}
        </button>
      </p>
      <Notice>{message ? (message === "sentAgain" ? c.sentAgain : t.authErrors[message]) : null}</Notice>
      <BackToSignIn onClick={onBack} />
    </AuthPage>
  );
}
