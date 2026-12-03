"use client";

import { CalendarDays, ExternalLink, PanelRightClose, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { shortDate } from "@/lib/quote";
import { createClient } from "@/lib/supabase/client";

/** What project_scope() returns: the confirmed brief and the agreed amounts. Never prices. */
export type Scope = {
  order_id: string;
  code: string;
  started_at: string;
  pm_name: string | null;
  project_name: string;
  overview: string;
  links: string[];
  output_formats: string[];
  items: { service: string; unit: "second" | "each"; qty: number }[];
  deadline: string | null;
  free_revisions: number;
};

/** The PM's side panel: what to make, by when, and how many free revisions. */
export function ScopePanel({ leadId, className = "", onClose }: { leadId: string; className?: string; onClose: () => void }) {
  const { t } = useLanguage();
  const s = t.scope;
  const [scope, setScope] = useState<Scope | null | "loading" | "error">("loading");

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("project_scope", { p_lead: leadId });
    setScope(error ? "error" : ((data as Scope | null) ?? null));
  }, [leadId]);
  useEffect(() => {
    // Loading from the database is the effect's job; state is set when the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <aside aria-label={s.title} className={`enter w-full flex-none flex-col ${className} gap-5 overflow-y-auto border-line bg-card p-5 lg:w-[360px] lg:border-l`}>
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-xl">{s.title}</h2>
        {scope && typeof scope === "object" ? <span className="rounded-full bg-soft px-2.5 py-1 text-xs font-semibold text-accent">{scope.code}</span> : null}
        <button type="button" className="btn-icon" onClick={onClose} aria-label={t.chat.brief.collapse} title={t.chat.brief.collapse}>
          <PanelRightClose aria-hidden className="size-5" />
        </button>
      </div>

      {scope === "loading" ? (
        <p className="py-10 text-center text-muted" role="status">{s.loading}</p>
      ) : scope === "error" || scope === null ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center text-muted">
          {s.loadError}
          <button type="button" className="btn-ghost" onClick={() => void load()}>{t.chat.retry}</button>
        </div>
      ) : (
        <>
          <section className="flex flex-col gap-1">
            <h3 className="font-semibold">{scope.project_name}</h3>
            <p className="text-sm whitespace-pre-line">{scope.overview}</p>
          </section>

          <section className="flex flex-col gap-2 rounded-xl bg-inset px-4 py-3 text-sm">
            <b>{s.items}</b>
            {scope.items.map((item, i) => (
              <p key={i} className="flex justify-between gap-3">
                <span>{item.service}</span>
                <span className="tabular-nums">{item.qty} {Number(item.qty) === 1 ? t.quote.unitOne[item.unit] : t.quote.unit[item.unit]}</span>
              </p>
            ))}
          </section>

          <section className="flex flex-col gap-2 text-sm">
            {scope.deadline ? (
              <p className="flex items-center gap-2">
                <CalendarDays aria-hidden className="size-4 text-accent" />
                {s.delivery} <b>{shortDate(scope.deadline)}</b>
              </p>
            ) : null}
            <p className="flex items-center gap-2">
              <RefreshCw aria-hidden className="size-4 text-accent" />
              {s.revisions.replace("{n}", String(scope.free_revisions))}
            </p>
            {scope.output_formats.length ? <p className="text-muted">{s.formats.replace("{list}", scope.output_formats.join(", "))}</p> : null}
          </section>

          {scope.links.length ? (
            <section className="flex flex-col gap-1.5 text-sm">
              <b>{s.references}</b>
              {scope.links.map((link) => (
                <a key={link} href={link} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 truncate text-accent underline-offset-2 hover:underline">
                  <ExternalLink aria-hidden className="size-3.5 flex-none" />
                  <span className="truncate">{link}</span>
                </a>
              ))}
            </section>
          ) : null}

          <p className="text-xs text-muted">{s.noPrices}</p>
        </>
      )}
    </aside>
  );
}
