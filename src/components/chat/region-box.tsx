"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useLanguage } from "@/lib/i18n";
import type { Currency } from "@/lib/order";
import type { RegionSignals } from "@/lib/region";
import { createClient } from "@/lib/supabase/client";

export type LeadRegion = { currency: Currency; region_signals: RegionSignals | null; region_check: boolean };

const countryName = (code: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
};

/**
 * Staff: which price list this lead is on, and what the guess saw. The client never sees it.
 * Only the Sale Lead or Owner changes it, with a reason (kept in the lead's history).
 */
export function RegionBox({ leadId, region, onChanged }: { leadId: string; region: LeadRegion; onChanged: () => Promise<void> }) {
  const { t } = useLanguage();
  const r = t.region;
  const user = useCurrentUser();
  const canChange = user.role === "sales_lead" || user.role === "owner";
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<Currency>(region.currency === "PKR" ? "USD" : "PKR");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = region.region_signals ?? {};

  const seen = [
    s.country ? r.network.replace("{place}", countryName(s.country) + (s.network ? ` (${s.network})` : "")) : null,
    s.tz ? r.timeZone.replace("{tz}", s.tz.split("/").pop()!.replace(/_/g, " ")) : null,
    s.lang ? r.language.replace("{lang}", s.lang) : null,
  ].filter(Boolean);

  async function save() {
    if (busy) return;
    if (reason.trim().length < 3) return setError(r.reasonNeeded);
    setBusy(true);
    setError(null);
    const { error: failed } = await createClient().rpc("set_lead_currency", { p_lead: leadId, p_currency: to, p_reason: reason.trim() });
    setBusy(false);
    if (failed) return setError(failed.message.includes("order_exists") ? r.orderExists : r.failed);
    setOpen(false);
    setReason("");
    await onChanged();
  }

  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-sm">{r.title}</b>
        <span className="rounded-full bg-soft px-2.5 py-0.5 text-sm font-semibold text-accent">{r.chip[region.currency]}</span>
        {canChange && !open ? (
          <button type="button" className="min-h-8 text-sm font-semibold text-accent underline underline-offset-2" onClick={() => setOpen(true)}>
            {r.change}
          </button>
        ) : null}
      </div>
      {region.region_check ? (
        <p className="flex items-start gap-1.5 rounded-[10px] border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-text">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
          {canChange ? r.checkLead : r.checkSales}
        </p>
      ) : null}
      {seen.length ? <p className="text-sm text-muted">{seen.join(" · ")}</p> : <p className="text-sm text-muted">{r.noSignals}</p>}
      {open ? (
        <div className="mt-1 flex flex-col gap-2 rounded-xl bg-inset p-3">
          <div role="radiogroup" aria-label={r.title} className="flex gap-2">
            {(["PKR", "USD"] as const).map((c) => (
              <label key={c} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm has-[:checked]:border-btn has-[:checked]:bg-soft">
                <input type="radio" name={`region-${leadId}`} className="accent-[var(--btn)]" checked={to === c} onChange={() => setTo(c)} />
                {r.chip[c]}
              </label>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-sm text-muted">
            {r.reason}
            <input className="field text-text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={r.reasonPh} />
          </label>
          {to !== region.currency ? <p className="text-sm text-muted">{r.effect}</p> : null}
          {error ? <p role="alert" className="text-sm font-semibold text-accent">{error}</p> : null}
          <div className="flex gap-2">
            <button type="button" className="btn btn-compact" disabled={busy} aria-busy={busy} onClick={save}>
              {r.save}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              {t.quote.approve.cancel}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
