"use client";

import { Check, ExternalLink, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { orderError, type OrderErrorKey } from "@/lib/order";
import { money } from "@/lib/quote";
import { createClient } from "@/lib/supabase/client";

export type ToCheck = {
  id: string;
  order_id: string;
  code: string;
  amount: number;
  advance_pct: number;
  proof_path: string;
  submitted_at: string;
  client: string;
  project: string;
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

/** Accountant (or Owner): advance screenshots waiting for a bank check. */
export function PaymentsPage({ initial }: { initial: ToCheck[] | null }) {
  const { t } = useLanguage();
  const p = t.payments;
  const [list, setList] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(initial?.[0]?.id ?? null);
  const [done, setDone] = useState<{ code: string; received: boolean } | null>(null);

  const reload = useCallback(async () => {
    const { data, error } = await createClient().rpc("payments_to_check");
    if (!error) {
      const next = (data as ToCheck[]) ?? [];
      setList(next);
      setOpenId((id) => (next.some((x) => x.id === id) ? id : (next[0]?.id ?? null)));
    }
  }, []);

  if (!list) return <p role="alert" className="text-muted">{p.loadFailed}</p>;
  const open = list.find((x) => x.id === openId) ?? null;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <p className="text-muted">{p.intro}</p>
        {list.length > 0 ? (
          <span className="ml-auto rounded-full bg-soft px-2.5 py-1 text-xs font-bold whitespace-nowrap text-accent">
            {p.count.replace("{n}", String(list.length))}
          </span>
        ) : null}
      </div>
      <div role="status" className="empty:hidden">
        {done ? (
          <p className="enter rounded-[10px] bg-soft p-3.5">{(done.received ? p.doneReceived : p.doneNot).replace("{code}", done.code)}</p>
        ) : null}
      </div>
      {list.length === 0 ? (
        <div className="rounded-[14px] border border-line bg-card px-6 py-12 text-center">
          <p className="font-display text-xl font-semibold">{p.emptyTitle}</p>
          <p className="mt-1 text-muted">{p.empty}</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] md:items-start">
          <ul className="overflow-hidden rounded-[14px] border border-line bg-card">
            {list.map((x) => (
              <li key={x.id} className="border-t border-line first:border-t-0">
                <button
                  type="button"
                  aria-current={x.id === openId}
                  onClick={() => setOpenId(x.id)}
                  className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-bg/70 aria-[current=true]:bg-soft"
                >
                  <span className="min-w-0">
                    <b className="block truncate">{x.client}</b>
                    <span className="block truncate text-sm text-muted">
                      {x.project} · {x.code}
                    </span>
                  </span>
                  <span className="flex flex-none flex-col items-end">
                    <b className="tabular-nums">{money(Number(x.amount))}</b>
                    <span className="text-xs text-muted">{when(x.submitted_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {open ? (
            <PaymentCheck
              key={open.id}
              item={open}
              onDone={async (received) => {
                setDone({ code: open.code, received });
                await reload();
              }}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function PaymentCheck({ item, onDone }: { item: ToCheck; onDone: (received: boolean) => Promise<void> }) {
  const { t } = useLanguage();
  const p = t.payments;
  const [url, setUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "received" | "not">("view");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<OrderErrorKey | "note_needed" | "payment_not_waiting" | null>(null);
  const pdf = item.proof_path.toLowerCase().endsWith(".pdf");

  useEffect(() => {
    let live = true;
    void createClient()
      .storage.from("payment-proofs")
      .createSignedUrl(item.proof_path, 600)
      .then(({ data }) => live && setUrl(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [item.proof_path]);

  async function decide(received: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await createClient().rpc("decide_advance", { p_payment: item.id, p_received: received, p_note: received ? null : note.trim() });
      if (failed) {
        const text = failed.message ?? "";
        setError(text.includes("note_needed") ? "note_needed" : text.includes("payment_not_waiting") ? "payment_not_waiting" : orderError(failed));
      } else await onDone(received);
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }

  return (
    <section aria-label={item.client} className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5">
      {url && !pdf ? (
        <a href={url} target="_blank" rel="noreferrer" className="group relative block overflow-hidden rounded-xl border border-line bg-inset">
          {/* Private, short-lived link; a plain img is fine. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={p.proofAlt.replace("{client}", item.client)} className="max-h-80 w-full object-contain" />
          <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-1 text-xs font-semibold">
            <ExternalLink aria-hidden className="size-3.5" />
            {p.openFull}
          </span>
        </a>
      ) : (
        <a href={url ?? undefined} target="_blank" rel="noreferrer" className="btn-ghost">
          <ExternalLink aria-hidden className="size-4" />
          {pdf ? p.openPdf : p.loadingProof}
        </a>
      )}

      <div className="flex flex-col gap-1.5 rounded-xl bg-inset px-4 py-3 text-sm">
        <span className="flex justify-between gap-3">
          <span className="text-muted">{p.expected}</span>
          <b className="tabular-nums">{p.expectedValue.replace("{amount}", money(Number(item.amount))).replace("{pct}", String(Number(item.advance_pct)))}</b>
        </span>
        <span className="flex justify-between gap-3">
          <span className="text-muted">{p.reference}</span>
          <b>{item.code}</b>
        </span>
        <span className="flex justify-between gap-3">
          <span className="text-muted">{p.sent}</span>
          <span>{when(item.submitted_at)}</span>
        </span>
      </div>
      <p className="text-sm text-muted">{p.checkHint}</p>

      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="size-4 flex-none" />
          {error === "note_needed" ? p.noteNeeded : error === "payment_not_waiting" ? p.notWaiting : t.order.errors[error]}
        </p>
      ) : null}

      {mode === "view" ? (
        <div className="flex flex-col gap-2">
          <button type="button" className="btn" onClick={() => setMode("received")}>
            <Check aria-hidden className="size-4" />
            {p.received}
          </button>
          <button type="button" className="btn-ghost" onClick={() => setMode("not")}>
            <X aria-hidden className="size-4" />
            {p.notReceived}
          </button>
        </div>
      ) : mode === "received" ? (
        <div className="flex flex-col gap-3 rounded-xl bg-soft p-3 text-sm">
          <p>{p.confirm.replace("{amount}", money(Number(item.amount))).replace("{code}", item.code)}</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-compact flex-1" disabled={busy} onClick={() => void decide(true)}>
              {p.yesReceived}
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setMode("view")}>
              {t.quote.approve.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl bg-inset p-3">
          <label className="flex flex-col gap-1.5 text-sm text-muted">
            {p.noteLabel}
            <textarea className="field text-text" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          </label>
          <div className="flex gap-2">
            <button type="button" className="btn btn-compact flex-1" disabled={busy || !note.trim()} onClick={() => void decide(false)}>
              {p.sendNote}
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setMode("view")}>
              {t.quote.approve.cancel}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
