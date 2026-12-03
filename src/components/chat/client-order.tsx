"use client";

import { Check, Clock, Copy, FileUp, Play, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { useLanguage } from "@/lib/i18n";
import { groupIban, orderError, proofPath, proofProblem, PROOF_TYPES, type OrderData, type OrderErrorKey } from "@/lib/order";
import { money, shortDate } from "@/lib/quote";
import { createClient } from "@/lib/supabase/client";

/** The client's order, or null before they accept. */
export function useOrder(leadId: string, enabled: boolean) {
  const [order, setOrder] = useState<OrderData | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("order_status", { p_lead: leadId });
    if (!error) setOrder((data as OrderData | null) ?? null);
  }, [leadId]);
  useEffect(() => {
    if (!enabled) return;
    // Loading from the database is the effect's job; state is set when the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [enabled, load]);
  return { order, reload: load };
}

/** Quote, Accepted, Advance, Project starts: tick when done, an icon for now, empty for later. */
export function OrderSteps({ step }: { step: number }) {
  const { t } = useLanguage();
  const icons: ComponentType<{ className?: string }>[] = [Check, Check, Clock, Play];
  return (
    <ol aria-label={t.chat.progress} className="flex">
      {t.order.steps.map((label, i) => {
        const done = i < step;
        const now = i === step;
        const Icon = icons[i];
        return (
          <li key={label} aria-current={now ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1 text-center">
            {i > 0 ? <span aria-hidden className={`absolute top-[13px] right-1/2 h-0.5 w-full ${i <= step ? "bg-btn" : "bg-line"}`} /> : null}
            <span
              aria-hidden
              className={`relative z-[1] flex size-7 items-center justify-center rounded-full border-2 ${
                done ? "border-btn bg-btn text-on" : now ? "border-btn bg-soft text-accent" : "border-line bg-card"
              }`}
            >
              {done ? <Check className="size-4" /> : now ? <Icon className="size-4" /> : null}
            </span>
            <span className={`text-[11px] ${now ? "font-bold" : done ? "" : "text-muted"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function ClientOrder({ order, reload }: { order: OrderData; reload: () => Promise<void> }) {
  const { t } = useLanguage();
  const o = t.order;
  const [file, setFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<OrderErrorKey | "type" | "size" | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const pay = order.payment;
  const checking = order.status === "checking";
  const started = order.status === "started";
  const step = started ? 4 : 2;

  // A short-lived link to the uploaded screenshot, so the client sees what they sent.
  useEffect(() => {
    if (!checking || !pay || pay.proof_path.endsWith(".pdf")) return;
    let live = true;
    void createClient()
      .storage.from("payment-proofs")
      .createSignedUrl(pay.proof_path, 600)
      .then(({ data }) => live && setPreview(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [checking, pay]);

  function pick(next: File | undefined) {
    if (!next) return;
    const problem = proofProblem(next);
    setError(problem);
    setFile(problem ? null : next);
  }

  async function send() {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const path = proofPath(order.id, file.name);
      const up = await supabase.storage.from("payment-proofs").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) setError("upload");
      else {
        const { error: failed } = await supabase.rpc("submit_advance", { p_order: order.id, p_path: path });
        if (failed) setError(orderError(failed));
        else {
          setFile(null);
          setReplacing(false);
          await reload();
        }
      }
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* Copy is a convenience; the text stays on screen. */
    }
  }

  const alert = error ? (
    <p role="alert" className="flex items-start gap-1.5 text-sm font-semibold text-accent">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
      {o.errors[error]}
    </p>
  ) : null;

  const uploader = (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        className="sr-only"
        accept={PROOF_TYPES.join(",")}
        aria-label={o.upload}
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files[0]);
        }}
        className="flex flex-col items-center gap-1 rounded-xl border-[1.5px] border-dashed border-line px-4 py-5 text-sm text-muted transition-colors hover:border-muted"
      >
        <FileUp aria-hidden className="size-5 text-accent" />
        <span className="font-semibold text-text">{file ? file.name : o.upload}</span>
        <span className="text-xs">{file ? o.changeFile : o.uploadHint}</span>
      </button>
      {alert}
      <button type="button" className="btn" disabled={!file || busy} onClick={() => void send()}>
        {busy ? o.sending : o.paid}
      </button>
    </div>
  );

  if (started)
    return (
      <div className="flex flex-col gap-4">
        <OrderSteps step={step} />
        <div className="flex flex-col gap-1 rounded-xl bg-soft px-4 py-3 text-sm">
          <b className="flex items-center gap-2">
            <Check aria-hidden className="size-4 text-accent" />
            {o.started}
          </b>
          <span>{order.pm_name ? o.yourPm.replace("{name}", order.pm_name) : o.pmSoon}</span>
        </div>
        <p className="flex justify-between text-sm">
          <span className="text-muted">{o.paidSoFar}</span>
          <b className="tabular-nums">{money(Number(order.advance_amount))}</b>
        </p>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <OrderSteps step={step} />
      <p className="rounded-xl bg-soft px-4 py-3 text-sm">
        <b>{t.quote.next}</b> {checking ? o.nextChecking : o.nextPay}
      </p>

      <p className="flex justify-between text-sm">
        <span className="text-muted">{o.total}</span>
        <span className="tabular-nums">{money(Number(order.total))}</span>
      </p>
      <p className="flex items-baseline justify-between">
        <span>{o.advance.replace("{pct}", String(Number(order.advance_pct)))}</span>
        <span className="font-display text-2xl font-semibold tabular-nums">{money(Number(order.advance_amount))}</span>
      </p>

      {order.status === "advance_rejected" && pay?.note ? (
        <div role="alert" className="rounded-xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn-text">
          <b className="block">{o.notFound}</b>
          {pay.note}
        </div>
      ) : null}

      {checking && !replacing ? (
        <>
          {preview ? (
            // The link is short-lived and private, so a plain img is fine here.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt={o.yourProof} className="max-h-44 w-full rounded-xl border border-line object-contain" />
          ) : (
            <p className="rounded-xl bg-inset px-4 py-3 text-sm">{o.proofSent.replace("{date}", pay ? shortDate(pay.submitted_at.slice(0, 10)) : "")}</p>
          )}
          <button type="button" className="btn-ghost" onClick={() => setReplacing(true)}>
            {o.replace}
          </button>
        </>
      ) : (
        <>
          {order.bank && order.bank.iban ? (
            <div className="flex flex-col gap-1.5 rounded-xl bg-inset px-4 py-3 text-sm">
              <b>{o.bankTransfer}</b>
              <Row label={o.accountTitle} value={order.bank.title} />
              <Row label={o.bank} value={order.bank.bank} />
              <Row label={o.iban} value={groupIban(order.bank.iban)} stack onCopy={() => void copy(order.bank!.iban, "iban")} copied={copied === "iban"} />
              <Row label={o.reference} value={order.code} strong onCopy={() => void copy(order.code, "code")} copied={copied === "code"} />
              <span className="text-xs text-muted">{o.referenceHint}</span>
            </div>
          ) : (
            <p className="rounded-xl bg-inset px-4 py-3 text-sm">{o.noBank}</p>
          )}
          {uploader}
          {replacing ? (
            <button type="button" className="btn-ghost" onClick={() => setReplacing(false)}>
              {t.quote.approve.cancel}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

function Row({ label, value, strong, stack, onCopy, copied }: { label: string; value: string; strong?: boolean; stack?: boolean; onCopy?: () => void; copied?: boolean }) {
  const { t } = useLanguage();
  return (
    <span className={`flex min-h-8 gap-x-2 ${stack ? "flex-col items-stretch" : "items-center justify-between"}`}>
      <span className="text-muted">{label}</span>
      <span className={`flex items-center gap-1 ${stack ? "justify-between" : ""}`}>
        <span className={`tabular-nums whitespace-nowrap ${stack ? "font-semibold tracking-wide" : "text-right"} ${strong ? "font-bold" : ""}`}>{value}</span>
        {onCopy ? (
          <button type="button" className="btn-icon !size-8 !min-h-8" onClick={onCopy} aria-label={t.order.copy.replace("{what}", label)} title={t.order.copy.replace("{what}", label)}>
            {copied ? <Check aria-hidden className="size-4 text-ok" /> : <Copy aria-hidden className="size-4" />}
          </button>
        ) : null}
      </span>
    </span>
  );
}
