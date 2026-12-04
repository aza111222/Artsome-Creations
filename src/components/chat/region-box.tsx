"use client";

import { Clock } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useLanguage } from "@/lib/i18n";
import type { Currency } from "@/lib/order";
import { createClient } from "@/lib/supabase/client";

export type LeadRegion = {
  currency: Currency;
  region_request?: Currency | null;
  region_request_note?: string | null;
  region_decision_note?: string | null;
};
export const REGION_COLUMNS = "currency, region_request, region_request_note, region_decision_note";

/**
 * Which price list a lead is on. It is set by itself from where the client is.
 * Salesperson: can ask for the other list with a reason (a client who insists).
 * Sale Lead / Owner: approve or decline that ask, or change it straight away.
 */
export function RegionBox({ leadId, region, onChanged }: { leadId: string; region: LeadRegion; onChanged: () => Promise<void> | void }) {
  const { t } = useLanguage();
  const r = t.region;
  const user = useCurrentUser();
  const decides = user.role === "sales_lead" || user.role === "owner";
  const other: Currency = region.currency === "PKR" ? "USD" : "PKR";
  const asked = region.region_request ?? null;
  const [form, setForm] = useState<"ask" | "change" | "decline" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(fn: string, args: Record<string, unknown>, needNote: boolean) {
    if (busy) return;
    if (needNote && note.trim().length < 3) return setError(r.reasonNeeded);
    setBusy(true);
    setError(null);
    const { error: failed } = await createClient().rpc(fn, args);
    setBusy(false);
    if (failed) return setError(failed.message.includes("order_exists") ? r.orderExists : r.failed);
    setForm(null);
    setNote("");
    await onChanged();
  }

  const close = () => {
    setForm(null);
    setError(null);
  };
  const open = (to: "ask" | "change" | "decline") => {
    setForm(to);
    setNote("");
  };
  const noteBox = (label: string, placeholder: string) => (
    <label className="flex flex-col gap-1 text-sm text-muted">
      {label}
      <input className="field text-text" maxLength={300} value={note} placeholder={placeholder} onChange={(e) => setNote(e.target.value)} autoFocus />
    </label>
  );
  const buttons = (label: string, onClick: () => void) => (
    <div className="flex gap-2">
      <button type="button" className="btn btn-compact" disabled={busy} aria-busy={busy} onClick={onClick}>
        {label}
      </button>
      <button type="button" className="btn-ghost" onClick={close}>
        {t.quote.approve.cancel}
      </button>
    </div>
  );
  const link = (label: string, to: "ask" | "change") => (
    <button type="button" className="min-h-8 text-sm font-semibold text-accent underline underline-offset-2" onClick={() => open(to)}>
      {label}
    </button>
  );

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-sm">{r.title}</b>
        <span className="rounded-full bg-soft px-2.5 py-0.5 text-sm font-semibold text-accent">{r.chip[region.currency]}</span>
        {!form && !asked ? (decides ? link(r.change, "change") : link(r.ask.replace("{list}", r.short[other]), "ask")) : null}
      </div>

      {/* A waiting ask: the Salesperson sees it is pending; the Sale Lead decides here. */}
      {asked ? (
        <div className="flex flex-col gap-2 rounded-xl border border-warn-line bg-warn-soft p-3 text-sm text-warn-text">
          <p className="flex items-start gap-1.5 font-semibold">
            <Clock aria-hidden className="mt-0.5 size-4 flex-none" />
            {(decides ? r.askedLead : r.askedSales).replace("{list}", r.short[asked])}
          </p>
          {region.region_request_note ? <p>“{region.region_request_note}”</p> : null}
          {decides && form !== "decline" ? (
            <div className="flex gap-2">
              <button type="button" className="btn btn-compact" disabled={busy} onClick={() => call("decide_region_request", { p_lead: leadId, p_approve: true, p_note: null }, false)}>
                {r.approve}
              </button>
              <button type="button" className="btn-ghost" onClick={() => open("decline")}>
                {r.decline}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {!asked && region.region_decision_note && !decides ? <p className="text-sm text-muted">{r.declined.replace("{note}", region.region_decision_note)}</p> : null}

      {form ? (
        <div className="flex flex-col gap-2 rounded-xl bg-inset p-3 text-sm">
          {form === "ask" ? noteBox(r.askWhy, r.askPh) : form === "decline" ? noteBox(r.declineWhy, r.declinePh) : null}
          {form !== "decline" ? <p className="text-muted">{r.effect}</p> : null}
          {error ? (
            <p role="alert" className="font-semibold text-accent">
              {error}
            </p>
          ) : null}
          {form === "ask"
            ? buttons(r.send, () => call("request_lead_currency", { p_lead: leadId, p_currency: other, p_note: note.trim() }, true))
            : form === "decline"
              ? buttons(r.decline, () => call("decide_region_request", { p_lead: leadId, p_approve: false, p_note: note.trim() }, true))
              : buttons(r.moveTo.replace("{list}", r.chip[other]), () => call("set_lead_currency", { p_lead: leadId, p_currency: other, p_reason: null }, false))}
        </div>
      ) : null}
    </section>
  );
}
