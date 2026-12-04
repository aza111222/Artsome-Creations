"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { useCur, useMoney } from "@/lib/money";
import {
  parsePrice,
  quoteError,
  shortDate,
  type QuoteErrorKey,
  type SavedQuote,
  type Unit,
} from "@/lib/quote";
import { createClient } from "@/lib/supabase/client";

export type ApprovalRow = {
  service: string;
  qty: number;
  price: number;
  normal: number;
};
type Mode = "view" | "change" | "no";

/** Sale Lead (or Owner) decides a quote that needs approval. Every rule is checked by decide_quote. */
export function QuoteApproval({
  saved,
  rows,
  units,
  maxPct,
  isOwner,
  reload,
}: {
  saved: SavedQuote;
  rows: ApprovalRow[];
  units: Record<string, Unit>;
  maxPct: number;
  isOwner: boolean;
  reload: () => Promise<void>;
}) {
  const money = useMoney();
  const cur = useCur();
  const { t } = useLanguage();
  const q = t.quote;
  const a = q.approve;
  const name = (key: string) =>
    t.brief.services[key as keyof typeof t.brief.services]?.name ?? key;

  const [mode, setMode] = useState<Mode>("view");
  const [total, setTotal] = useState(
    String(saved.target_total ?? saved.final_total ?? ""),
  );
  const [date, setDate] = useState(saved.deadline ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<QuoteErrorKey | null>(null);

  const discount = Number(saved.discount_amount ?? 0);
  const early = Boolean(
    saved.deadline &&
    saved.earliest_date &&
    saved.deadline < saved.earliest_date,
  );
  const ownerOnly = Boolean(saved.needs_owner) && !isOwner;
  const newTotal = parsePrice(total);
  const changed =
    newTotal !== null &&
    (newTotal !== Number(saved.target_total ?? saved.final_total) ||
      date !== (saved.deadline ?? ""));

  async function decide(approve: boolean, change: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await createClient().rpc("decide_quote", {
        p_quote: saved.id,
        p_approve: approve,
        p_note: note.trim() || null,
        p_total: change && newTotal !== null ? newTotal : null,
        p_deadline: change && date ? date : null,
      });
      if (failed) setError(quoteError(failed));
      else await reload();
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2 rounded-xl bg-soft px-4 py-3 text-sm font-semibold">
        <Check aria-hidden className="size-4 text-accent" />
        {a.title}
        <span className="ml-auto font-normal text-muted">
          {q.version.replace("{n}", String(saved.version))}
        </span>
      </div>

      <section className="flex flex-col gap-1.5 rounded-xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn-text">
        <b>{a.why}</b>
        {discount > 0 ? (
          <p>
            {a.discount
              .replace("{amount}", money(discount))
              .replace("{pct}", String(Number(saved.discount_pct ?? 0)))
              .replace(
                "{reason}",
                saved.discount_reason ? q.reasons[saved.discount_reason] : "-",
              )}
          </p>
        ) : null}
        {saved.rush ? (
          <p>
            {a.dateRush
              .replace(
                "{date}",
                saved.deadline ? shortDate(saved.deadline) : "-",
              )
              .replace("{amount}", money(Number(saved.rush_amount ?? 0)))}
          </p>
        ) : early ? (
          <p>
            {a.dateAsk
              .replace("{date}", shortDate(saved.deadline as string))
              .replace("{earliest}", shortDate(saved.earliest_date as string))}
          </p>
        ) : null}
        {ownerOnly ? (
          <p className="font-semibold">
            {a.ownerOnly.replace("{max}", String(maxPct))}
          </p>
        ) : null}
      </section>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-muted">{a.items}</h3>
        <ul className="flex flex-col gap-1.5 text-sm">
          {rows.map((r) => (
            <li
              key={r.service}
              className="flex items-baseline justify-between gap-3"
            >
              <span>
                {name(r.service)}
                <span className="block text-xs text-muted">
                  {a.row
                    .replace("{qty}", String(r.qty))
                    .replace("{unit}", q.unit[units[r.service] ?? "each"])
                    .replace("{price}", money(r.price))}
                  {r.price !== r.normal ? ` (${money(r.normal)})` : ""}
                </span>
              </span>
              <b className="tabular-nums">{money(r.qty * r.price)}</b>
            </li>
          ))}
        </ul>
        <p className="flex justify-between text-sm text-muted">
          {a.normal}
          <span className="tabular-nums">
            {money(Number(saved.default_total ?? 0))}
          </span>
        </p>
        <p className="flex justify-between font-semibold">
          {a.clientTotal}
          <span className="tabular-nums">
            {money(Number(saved.client_total))}
          </span>
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="flex items-center gap-1.5 text-sm font-semibold text-accent"
        >
          <TriangleAlert aria-hidden className="size-4 flex-none" />
          {q.errors[error]}
        </p>
      ) : null}

      {mode === "view" ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="btn"
            disabled={busy || ownerOnly}
            onClick={() => void decide(true, false)}
          >
            {a.approve}
          </button>
          {!ownerOnly ? (
            <p className="text-center text-xs text-muted">{a.approveHint}</p>
          ) : null}
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => setMode("change")}
          >
            {a.change}
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => setMode("no")}
          >
            {a.no}
          </button>
        </div>
      ) : mode === "change" ? (
        <div className="flex flex-col gap-3 rounded-xl bg-inset p-3">
          <label className="flex flex-col gap-1.5 text-sm text-muted">
            {cur(a.newTotal)}
            <input
              className="field text-text"
              inputMode="decimal"
              value={total}
              aria-invalid={newTotal === null}
              onChange={(e) => setTotal(e.target.value)}
            />
          </label>
          {newTotal === null ? (
            <p className="text-xs text-accent">{a.badNumber}</p>
          ) : null}
          <label className="flex flex-col gap-1.5 text-sm text-muted">
            {a.newDate}
            <input
              className="field text-text"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm text-muted">
            {a.changeNote}
            <textarea
              className="field text-text"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn flex-1"
              disabled={busy || !changed || !note.trim()}
              onClick={() => void decide(true, true)}
            >
              {a.approveChanged}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={busy}
              onClick={() => setMode("view")}
            >
              {a.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl bg-inset p-3">
          <label className="flex flex-col gap-1.5 text-sm text-muted">
            {a.noNote}
            <textarea
              className="field text-text"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoFocus
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn flex-1"
              disabled={busy || !note.trim()}
              onClick={() => void decide(false, false)}
            >
              {a.sendNo}
            </button>
            <button
              type="button"
              className="btn-ghost"
              disabled={busy}
              onClick={() => setMode("view")}
            >
              {a.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
