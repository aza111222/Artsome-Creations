"use client";

import { Clapperboard, MessageSquare, Plus } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useLanguage } from "@/lib/i18n";

export function DashboardHome() {
  const { t } = useLanguage();
  const d = t.dashboard;
  const user = useCurrentUser();
  const [asked, setAsked] = useState(false);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div>
        <h2 className="text-3xl break-words">
          {d.welcome}, {user.name}
        </h2>
        <p className="text-muted">{d.intro}</p>
      </div>

      <section className="flex flex-col gap-2 rounded-[14px] border border-line bg-card p-5">
        <Clapperboard aria-hidden className="size-8 text-btn" />
        <h3 className="text-2xl">{d.reviewTitle}</h3>
        <p className="max-w-prose text-muted">{d.reviewBody}</p>
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <section className="flex flex-[999_1_380px] flex-col gap-3">
          <h3 className="text-xl">{d.projectsTitle}</h3>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-dashed border-line py-3 pr-3 pl-5">
            <p className="text-muted">{d.projectsEmpty}</p>
            <button type="button" className="btn btn-compact" onClick={() => setAsked(true)}>
              <Plus aria-hidden className="size-5" />
              {d.newProject}
            </button>
          </div>
          {/* Not connected yet, so say that instead of doing nothing. */}
          <p role="status" className="text-muted">{asked ? d.newProjectNotReady : null}</p>
        </section>
        <section className="flex flex-[1_1_280px] flex-col gap-3">
          <h3 className="text-xl">{d.paymentsTitle}</h3>
          <p className="flex min-h-[70px] items-center rounded-[14px] border border-dashed border-line px-5 py-3 text-muted">{d.paymentsEmpty}</p>
        </section>
      </div>
    </div>
  );
}

export function PickFromList({ kind }: { kind: "projects" | "messages" }) {
  const { t } = useLanguage();
  const Icon = kind === "messages" ? MessageSquare : Clapperboard;

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted">
      <Icon aria-hidden className="size-10" />
      <p>{kind === "messages" ? t.lists.messagesPick : t.lists.projectsPick}</p>
    </div>
  );
}
