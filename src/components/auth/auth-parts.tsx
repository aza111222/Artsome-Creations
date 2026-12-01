"use client";

import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Logo } from "@/components/logo";
import { PreferenceControls } from "@/components/preference-controls";
import { useLanguage } from "@/lib/i18n";

export function Field({ label, hint, ...input }: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-left font-semibold">
      {label}
      <input className="field font-normal" required {...input} />
      {hint ? <span className="text-sm font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    // Takes no space until there is something to say.
    <div role="status" className="empty:-mt-4">
      {children ? <p className="enter rounded-[10px] bg-soft p-3.5">{children}</p> : null}
    </div>
  );
}

export function BackToSignIn({ onClick }: { onClick: () => void }) {
  const { t } = useLanguage();
  return (
    <button type="button" className="flex min-h-11 items-center justify-center gap-2 font-semibold hover:text-accent" onClick={onClick}>
      <ArrowLeft aria-hidden className="size-4" />
      {t.login.back}
    </button>
  );
}

/** One step per screen: logo in the corner, then icon, heading, short line and the action. */
export function AuthPage({ icon: Icon, title, intro, children }: { icon: LucideIcon; title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col gap-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <Logo width={150} />
        <PreferenceControls />
      </header>
      <main className="enter mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center gap-4 pb-16 text-center">
        <Icon aria-hidden className="size-10 self-center text-btn" />
        <h1 className="text-[28px] text-balance">{title}</h1>
        <div className="text-pretty break-words text-muted">{intro}</div>
        {children}
      </main>
    </div>
  );
}
