"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Logo } from "@/components/logo";
import { PreferenceControls } from "@/components/preference-controls";
import { useLanguage } from "@/lib/i18n";
import { BouncingBall } from "./bouncing-ball";

type Notice = "signInNotReady" | "quoteNotReady" | null;

export function LoginScreen() {
  const { t } = useLanguage();
  const [view, setView] = useState<"signIn" | "quote">("signIn");
  const [notice, setNotice] = useState<Notice>(null);
  const l = t.login;

  function show(next: "signIn" | "quote") {
    setView(next);
    setNotice(null);
  }

  // Forms are not connected yet. Say so instead of pretending to succeed.
  function submit(event: FormEvent, message: Notice) {
    event.preventDefault();
    setNotice(message);
  }

  const status = (
    <div role="status">
      {notice ? (
        <div className="enter flex flex-col gap-2 rounded-[10px] bg-soft p-3.5">
          <p>{l[notice]}</p>
          <Link href="/dashboard" className="font-bold text-accent underline underline-offset-4">
            {l.preview}
          </Link>
        </div>
      ) : null}
    </div>
  );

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
            <div key="signIn" className="enter flex w-full max-w-[380px] flex-col gap-4">
              <h2 className="text-[28px]">{l.signIn}</h2>
              <form className="flex flex-col gap-4" onSubmit={(event) => submit(event, "signInNotReady")}>
                <label className="flex flex-col gap-1.5 font-semibold">
                  {l.email}
                  <input className="field font-normal" type="email" name="email" autoComplete="email" spellCheck={false} placeholder={l.emailHint} required />
                </label>
                <label className="flex flex-col gap-1.5 font-semibold">
                  {l.password}
                  <input className="field font-normal" type="password" name="password" autoComplete="current-password" required />
                </label>
                <button type="submit" className="btn">{l.signIn}</button>
              </form>
              <button type="button" className="btn-ghost" onClick={() => setNotice("signInNotReady")}>{l.google}</button>
              <button type="button" className="min-h-11 font-semibold text-accent" onClick={() => setNotice("signInNotReady")}>
                {l.forgot}
              </button>
              {status}
              <div className="flex flex-col gap-2.5 border-t border-line pt-4">
                <p className="text-center text-muted">{l.newClient}</p>
                <button type="button" className="btn-ghost" onClick={() => show("quote")}>{l.quote}</button>
              </div>
            </div>
          ) : (
            <form key="quote" className="enter flex w-full max-w-[380px] flex-col gap-3.5" onSubmit={(event) => submit(event, "quoteNotReady")}>
              <h2 className="text-[28px]">{l.quote}</h2>
              <p className="text-muted">{l.quoteIntro}</p>
              <label className="flex flex-col gap-1.5 font-semibold">
                {l.name}
                <input className="field font-normal" name="name" autoComplete="name" required />
              </label>
              <label className="flex flex-col gap-1.5 font-semibold">
                {l.email}
                <input className="field font-normal" type="email" name="email" autoComplete="email" required />
              </label>
              <label className="flex flex-col gap-1.5 font-semibold">
                {l.need}
                <textarea className="field resize-y py-3 font-normal" name="need" rows={4} required />
              </label>
              {status}
              <button type="submit" className="btn">{l.send}</button>
              <button type="button" className="btn-ghost" onClick={() => show("signIn")}>{l.back}</button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
