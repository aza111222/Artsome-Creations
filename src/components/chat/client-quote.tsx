"use client";

import { CalendarDays, Check, ReceiptText, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { shortDate } from "@/lib/quote";
import { orderError, type OrderErrorKey } from "@/lib/order";
import { createClient } from "@/lib/supabase/client";

/** What client_quote returns. No minimums, discount reasons or internal notes. */
export type ClientQuoteData = {
  currency?: "PKR" | "USD";
  id: string;
  version: number;
  status?: "sent" | "accepted";
  lines: { service: string; unit: "second" | "each" | "minute"; qty: number; amount: number }[];
  regular_total: number;
  /** Saved by the Owner's package steps (bigger order, lower rate). */
  package_saving?: number;
  discount: number;
  rush_amount: number;
  total: number;
  deadline: string | null;
  free_revisions: number;
  note: string | null;
  valid_until: string | null;
  advance_pct: number;
};

/** Whole percent of a saving (one decimal when under 1%). */
const pctOf = (part: number, of: number) => {
  const pct = of > 0 ? (part * 100) / of : 0;
  return pct < 1 ? Math.round(pct * 10) / 10 : Math.round(pct);
};

/** The client's latest sent quote, or null. Loaded once per lead and again when asked. */
export function useClientQuote(leadId: string, enabled: boolean) {
  const [quote, setQuote] = useState<ClientQuoteData | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("client_quote", { p_lead: leadId });
    if (!error) setQuote((data as ClientQuoteData | null) ?? null);
  }, [leadId]);
  useEffect(() => {
    if (!enabled) return;
    // Loading from the database is the effect's job; state is set when the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [enabled, load]);
  return { quote, reload: load };
}

export function ClientQuote({ quote, onAccepted }: { quote: ClientQuoteData; onAccepted?: () => Promise<void> }) {
  const money = (n: number) => formatMoney(n, quote.currency ?? "USD");
  const { t } = useLanguage();
  const c = t.quote.client;
  const units = t.quote.unit;
  const ones = t.quote.unitOne;
  const total = Number(quote.total);
  const advance = Math.round(total * Number(quote.advance_pct)) / 100;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">{c.title}</h3>
        {quote.valid_until ? <span className="text-sm text-muted">{c.valid.replace("{date}", shortDate(quote.valid_until.slice(0, 10)))}</span> : null}
      </div>

      <ul className="flex flex-col gap-3 text-sm">
        {quote.lines.map((line, i) => (
          <li key={i} className="flex items-baseline justify-between gap-3">
            <span>
              {line.service}
              <span className="block text-xs text-muted">
                {line.qty} {Number(line.qty) === 1 ? ones[line.unit] : units[line.unit]}
              </span>
            </span>
            <span className="tabular-nums">{money(Number(line.amount))}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
        {Number(quote.discount) > 0 || Number(quote.package_saving ?? 0) > 0 ? (
          <>
            <p className="flex justify-between text-muted">
              {c.regular}
              <span className="tabular-nums line-through">{money(Number(quote.regular_total))}</span>
            </p>
            {Number(quote.package_saving ?? 0) > 0 ? (
              <p className="flex justify-between font-semibold text-ok">
                {`${c.packageSaving} (${pctOf(Number(quote.package_saving), Number(quote.regular_total))}%)`}
                <span className="tabular-nums">- {money(Number(quote.package_saving))}</span>
              </p>
            ) : null}
            {Number(quote.discount) > 0 ? (
              <p className="flex justify-between font-semibold text-ok">
                {`${c.saving} (${pctOf(Number(quote.discount), Number(quote.regular_total) - Number(quote.package_saving ?? 0))}%)`}
                <span className="tabular-nums">- {money(Number(quote.discount))}</span>
              </p>
            ) : null}
          </>
        ) : null}
        {Number(quote.rush_amount) > 0 ? (
          <p className="flex justify-between text-muted">
            {c.rush}
            <span className="tabular-nums">{money(Number(quote.rush_amount))}</span>
          </p>
        ) : null}
        <p className="flex items-baseline justify-between text-base font-semibold">
          {c.total}
          <span className="font-display text-2xl tabular-nums">{money(total)}</span>
        </p>
      </div>

      <div className="flex flex-col gap-2 rounded-xl bg-inset px-4 py-3 text-sm">
        {quote.deadline ? (
          <p className="flex items-center gap-2">
            <CalendarDays aria-hidden className="size-4 flex-none text-accent" />
            {c.delivery} <b>{shortDate(quote.deadline)}</b>
          </p>
        ) : null}
        <p className="flex items-center gap-2">
          <RefreshCw aria-hidden className="size-4 flex-none text-accent" />
          {c.revisions.replace("{n}", String(quote.free_revisions))}
        </p>
      </div>

      {quote.note ? <p className="text-sm whitespace-pre-line">{quote.note}</p> : null}

      <p className="rounded-xl bg-soft px-4 py-3 text-sm">
        <b>{t.quote.next}</b> {c.next.replace("{pct}", String(Number(quote.advance_pct))).replace("{amount}", money(advance))}
      </p>
      {quote.status !== "accepted" && onAccepted ? <Accept quote={quote} onAccepted={onAccepted} /> : null}
      <p className="text-center text-xs text-muted">{c.questions}</p>
    </div>
  );
}

/** Accept lives only in the side panel, after the client has seen the whole quote. One check first, so a stray tap does not accept. */
function Accept({ quote, onAccepted }: { quote: ClientQuoteData; onAccepted: () => Promise<void> }) {
  const money = (n: number) => formatMoney(n, quote.currency ?? "USD");
  const { t } = useLanguage();
  const c = t.quote.client;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<OrderErrorKey | null>(null);
  async function accept() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await createClient().rpc("accept_quote", { p_quote: quote.id });
      if (failed) setError(orderError(failed));
      else await onAccepted();
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }
  const total = Number(quote.total);
  const advance = Math.round(total * Number(quote.advance_pct)) / 100;
  if (asking)
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-inset p-3 text-sm">
        <p>{c.confirm.replace("{total}", money(total)).replace("{amount}", money(advance))}</p>
        {error ? <p role="alert" className="font-semibold text-accent">{t.order.errors[error]}</p> : null}
        <div className="flex gap-2">
          <button type="button" className="btn btn-compact flex-1" disabled={busy} onClick={() => void accept()}>
            <Check aria-hidden className="size-4" />
            {c.yes}
          </button>
          <button type="button" className="btn-ghost" onClick={() => setAsking(false)}>
            {t.quote.approve.cancel}
          </button>
        </div>
      </div>
    );
  return (
    <button type="button" className="btn" onClick={() => setAsking(true)}>
      {c.accept}
    </button>
  );
}

/** Short quote card in the chat. Details open in the side panel. */
export function QuoteChatCard({ quote, onView }: { quote: ClientQuoteData; onView: () => void }) {
  const money = (n: number) => formatMoney(n, quote.currency ?? "USD");
  const { t } = useLanguage();
  const c = t.quote.client;
  return (
    <li className="flex justify-start">
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-[14px] border border-line bg-card p-4">
        <div className="flex items-center gap-2">
          <ReceiptText aria-hidden className="size-4 flex-none text-accent" />
          <b>{c.title}</b>
          <span className="text-sm text-muted">· {t.quote.version.replace("{n}", String(quote.version))}</span>
          {quote.valid_until ? (
            <span className="ml-auto rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-muted">
              {c.valid.replace("{date}", shortDate(quote.valid_until.slice(0, 10)))}
            </span>
          ) : null}
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col">
            <span className="font-display text-2xl font-semibold tabular-nums">{money(Number(quote.total))}</span>
            {Number(quote.discount) + Number(quote.package_saving ?? 0) > 0 ? (
              <span className="text-sm font-semibold text-ok">{c.save.replace("{amount}", money(Number(quote.discount) + Number(quote.package_saving ?? 0)))}</span>
            ) : null}
          </div>
          {quote.deadline ? (
            <span className="flex items-center gap-1.5 text-sm text-muted">
              <CalendarDays aria-hidden className="size-4" />
              {c.delivery} <b className="text-text">{shortDate(quote.deadline)}</b>
            </span>
          ) : null}
        </div>
        {quote.status === "accepted" ? (
          <>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-ok">
              <Check aria-hidden className="size-4" />
              {c.acceptedLine}
            </p>
            <button type="button" className="btn-ghost w-full" onClick={onView}>
              {c.viewOrder}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-ghost w-full" onClick={onView}>
              {c.view}
            </button>
            <p className="-mt-1 text-center text-xs text-muted">{c.viewHint}</p>
          </>
        )}
      </div>
    </li>
  );
}

/** An older quote that a newer version replaced. */
export function ReplacedQuoteCard({ name, latest }: { name: string; latest: number }) {
  const { t } = useLanguage();
  return (
    <li className="flex justify-start">
      <div className="flex items-center gap-2 rounded-xl border border-line px-3.5 py-2.5 text-sm text-muted">
        <ReceiptText aria-hidden className="size-4 flex-none" />
        <span className="line-through">{name}</span>
        <span>{t.quote.client.replaced.replace("{n}", String(latest))}</span>
      </div>
    </li>
  );
}
