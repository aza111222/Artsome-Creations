"use client";

import type { ComponentProps, ReactNode } from "react";
import { Logo } from "@/components/logo";
import { PreferenceControls } from "@/components/preference-controls";

export function Field({ label, hint, ...input }: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1.5 font-semibold">
      {label}
      <input className="field font-normal" required {...input} />
      {hint ? <span className="text-sm font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status">
      {children ? <p className="enter rounded-[10px] bg-soft p-3.5">{children}</p> : null}
    </div>
  );
}

/** Centred single card, for the confirm, reset and account pages. */
export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center gap-8 p-6">
      <div className="flex w-full justify-end">
        <PreferenceControls />
      </div>
      <Logo width={220} />
      <main className="enter flex w-full max-w-[380px] flex-col gap-4">
        <h1 className="text-[28px]">{title}</h1>
        {children}
      </main>
    </div>
  );
}
