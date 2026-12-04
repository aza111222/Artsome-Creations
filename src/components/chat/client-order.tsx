"use client";

import { Check, Clock, Copy, Download, FileUp, Play, TriangleAlert, Zap } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { useLanguage } from "@/lib/i18n";
import { atWork, cash, cleanTid, groupIban, minutesText, orderError, proofPath, proofProblem, PROOF_TYPES, tidOk, type OrderData, type OrderErrorKey, type PayMethod } from "@/lib/order";
import { shortDate } from "@/lib/quote";
import { currentSignals } from "@/lib/region";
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
  const icons: ComponentType<{ className?: string; strokeWidth?: number }>[] = [Check, Check, Clock, Play];
  return (
    <ol aria-label={t.chat.progress} className="flex">
      {t.order.steps.map((label, i) => {
        const done = i < step;
        const now = i === step;
        const Icon = icons[i];
        return (
          <li key={label} aria-current={now ? "step" : undefined} className="relative flex flex-1 flex-col items-center gap-1 text-center">
            {i > 0 ? <span aria-hidden className={`absolute top-[13px] right-1/2 h-0.5 w-full ${i <= step ? "bg-btn" : "bg-line"}`} /> : null}
            {now ? (
              // The step in progress is the icon itself, circle-sized (not a small icon inside a circle).
              <span aria-hidden className="relative z-[1] flex size-7 items-center justify-center rounded-full bg-card text-btn">
                <Icon className="size-7" strokeWidth={1.5} />
              </span>
            ) : (
              <span
                aria-hidden
                className={`relative z-[1] flex size-7 items-center justify-center rounded-full border-2 ${done ? "border-btn bg-btn text-on" : "border-line bg-card"}`}
              >
                {done ? <Check className="size-4" /> : null}
              </span>
            )}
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
  const started = order.status === "started";
  const checking = order.status === "checking";
  const [replacing, setReplacing] = useState(false);

  if (started && order.invoice) return <InvoiceView order={order} />;

  return (
    <div className="flex flex-col gap-4">
      <OrderSteps step={started ? 4 : 2} />
      <p className="flex items-baseline justify-between">
        <span>{o.advance.replace("{pct}", String(Number(order.advance_pct)))}</span>
        <span className="font-display text-2xl font-semibold tabular-nums">{cash(order.advance_amount, order.currency)}</span>
      </p>
      <p className="-mt-3 flex justify-between text-sm text-muted">
        <span>{o.total}</span>
        <span className="tabular-nums">{cash(order.total, order.currency)}</span>
      </p>

      {order.status === "advance_rejected" && order.payment?.note ? (
        <div role="alert" className="rounded-xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn-text">
          <b className="block">{o.notFound}</b>
          {order.payment.note}
        </div>
      ) : null}

      {checking && !replacing && order.payment ? (
        <Checking order={order} onReplace={() => setReplacing(true)} reload={reload} />
      ) : (
        <PayForm order={order} reload={reload} onCancel={replacing ? () => setReplacing(false) : undefined} />
      )}
    </div>
  );
}

/** Pick a method, see where to pay, give the TID; the screenshot is optional. */
function PayForm({ order, reload, onCancel }: { order: OrderData; reload: () => Promise<void>; onCancel?: () => void }) {
  const { t } = useLanguage();
  const o = t.order;
  const methods = order.methods ?? [];
  const [methodId, setMethodId] = useState(methods[0]?.id ?? null);
  const [tid, setTid] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<OrderErrorKey | "type" | "size" | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const method = methods.find((m) => m.id === methodId) ?? null;
  const usual = order.hours.avg_minutes ? minutesText(order.hours.avg_minutes) : null;

  function pick(next: File | undefined) {
    if (!next) return;
    const problem = proofProblem(next);
    setError(problem);
    setFile(problem ? null : next);
  }

  async function send() {
    if (!method || !tidOk(tid) || busy) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      let path: string | null = null;
      if (file) {
        path = proofPath(order.id, file.name);
        const up = await supabase.storage.from("payment-proofs").upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) {
          setError("upload");
          setBusy(false);
          return;
        }
      }
      const { error: failed } = await supabase.rpc("submit_advance", {
        p_order: order.id,
        p_method: method.id,
        p_tid: cleanTid(tid),
        p_path: path,
        // Where the payment was sent from; a PKR payment from a foreign network is marked for the Accountant.
        p_signals: await currentSignals(),
      });
      if (failed) setError(orderError(failed));
      else await reload();
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(false);
  }

  if (methods.length === 0) return <p className="rounded-xl bg-inset px-4 py-3 text-sm">{o.noBank}</p>;

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">{o.howPay}</legend>
        {methods.map((m) => (
          <label key={m.id} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 transition-colors ${methodId === m.id ? "border-btn bg-soft" : "border-line hover:border-muted"}`}>
            <input type="radio" name="method" className="mt-1 size-4 flex-none accent-[var(--btn)]" checked={methodId === m.id} onChange={() => setMethodId(m.id)} />
            <span className="min-w-0 flex-1">
              <b className="block">{m.kind === "bank" && m.auto ? o.raastBank.replace("{bank}", m.provider) : m.provider}</b>
              <Speed auto={m.auto} usual={usual} />
            </span>
          </label>
        ))}
      </fieldset>

      {method ? <MethodDetails method={method} code={order.code} /> : null}

      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {o.tid}
        <input
          className="field font-normal tabular-nums"
          value={tid}
          inputMode="text"
          autoComplete="off"
          maxLength={70}
          aria-invalid={tid.trim() !== "" && !tidOk(tid)}
          aria-describedby="tid-hint"
          onChange={(e) => setTid(e.target.value)}
        />
        <span id="tid-hint" className="font-normal text-muted">{o.tidHint}</span>
      </label>

      <input ref={input} type="file" className="sr-only" accept={PROOF_TYPES.join(",")} aria-label={o.upload} onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" onClick={() => input.current?.click()} className="flex items-center gap-2 self-start text-sm text-muted">
        <FileUp aria-hidden className="size-4 text-accent" />
        {file ? <span className="font-semibold text-text">{file.name}</span> : <span><b className="text-accent">{o.addScreenshot}</b> {o.optional}</span>}
      </button>

      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
          {o.errors[error]}
        </p>
      ) : null}
      <button type="button" className="btn" disabled={!method || !tidOk(tid) || busy} onClick={() => void send()}>
        {busy ? o.sending : o.paid}
      </button>
      {onCancel ? <button type="button" className="btn-ghost" onClick={onCancel}>{t.quote.approve.cancel}</button> : null}
    </div>
  );
}

function Speed({ auto, usual }: { auto: boolean; usual: string | null }) {
  const { t } = useLanguage();
  return auto ? (
    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-xs font-bold text-ok">
      <Zap aria-hidden className="size-3" />
      {t.order.fast}
    </span>
  ) : (
    <span className="mt-1 inline-block rounded-full bg-inset px-2 py-0.5 text-xs font-semibold text-muted">
      {usual ? t.order.slowUsual.replace("{time}", usual) : t.order.slow}
    </span>
  );
}

function MethodDetails({ method, code }: { method: PayMethod; code: string }) {
  const { t } = useLanguage();
  const o = t.order;
  const [copied, setCopied] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    if (!method.qr_path) return;
    let live = true;
    void createClient().storage.from("payment-qr").createSignedUrl(method.qr_path, 600).then(({ data }) => live && setQr(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [method.qr_path]);
  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* Copy is a convenience; the text stays on screen. */
    }
  }
  const numberLabel = method.kind === "bank" ? o.iban : method.kind === "wallet" ? o.walletNumber : method.kind === "payoneer" ? o.payoneerTo : o.accountNumber;
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-inset px-4 py-3 text-sm">
      {qr ? (
        // Private, short-lived link; a plain img is fine.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt={o.qrAlt.replace("{name}", method.provider)} className="size-36 self-center rounded-lg border border-line bg-white object-contain p-1" />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {qr ? <span className="text-center text-xs text-muted">{o.scanOr}</span> : null}
        <Row label={o.accountTitle} value={method.title} />
        <Row label={numberLabel} value={method.kind === "bank" ? groupIban(method.number) : method.number} stack onCopy={() => void copy(method.number, "n")} copied={copied === "n"} />
        <Row label={o.reference} value={code} strong onCopy={() => void copy(code, "code")} copied={copied === "code"} />
        <span className="text-xs text-muted">{o.referenceHint}</span>
      </div>
    </div>
  );
}

/** After "I have paid": auto methods check by themselves; others wait for working hours. */
function Checking({ order, onReplace, reload }: { order: OrderData; onReplace: () => void; reload: () => Promise<void> }) {
  const { t } = useLanguage();
  const o = t.order;
  const pay = order.payment!;
  const [preview, setPreview] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<OrderErrorKey | "type" | "size" | null>(null);
  const open = atWork(order.hours);
  const usual = order.hours.avg_minutes ? minutesText(order.hours.avg_minutes) : null;

  useEffect(() => {
    if (!pay.proof_path || pay.proof_path.endsWith(".pdf")) return;
    let live = true;
    void createClient().storage.from("payment-proofs").createSignedUrl(pay.proof_path, 600).then(({ data }) => live && setPreview(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [pay.proof_path]);

  async function attach(file: File | undefined) {
    if (!file) return;
    const problem = proofProblem(file);
    if (problem) return setError(problem);
    const supabase = createClient();
    const path = proofPath(order.id, file.name);
    const up = await supabase.storage.from("payment-proofs").upload(path, file, { contentType: file.type });
    if (up.error) return setError("upload");
    const { error: failed } = await supabase.rpc("attach_proof", { p_payment: pay.id, p_path: path });
    if (failed) setError(orderError(failed));
    else await reload();
  }

  const hours = o.hours
    .replace("{start}", `${String(order.hours.start).padStart(2, "0")}:00`)
    .replace("{end}", `${String(order.hours.end).padStart(2, "0")}:00`);
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl bg-soft px-4 py-3 text-sm">
        {pay.auto ? (
          <>
            <b className="block">{o.autoTitle}</b>
            {o.autoBody}
          </>
        ) : (
          <>
            <b className="block">{o.thanks}</b>
            {open ? (usual ? o.openUsual.replace("{time}", usual) : o.openSoon) : o.closed.replace("{hours}", hours)}
          </>
        )}
      </div>
      <p className="flex justify-between text-sm">
        <span className="text-muted">{o.sentWith.replace("{method}", pay.method ?? "")}</span>
        <span>{shortDate(pay.submitted_at.slice(0, 10))}</span>
      </p>
      <p className="flex justify-between text-sm">
        <span className="text-muted">TID</span>
        <b className="tabular-nums">{pay.tid}</b>
      </p>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt={o.yourProof} className="max-h-44 w-full rounded-xl border border-line object-contain" />
      ) : (
        <>
          <input ref={input} type="file" className="sr-only" accept={PROOF_TYPES.join(",")} aria-label={o.upload} onChange={(e) => void attach(e.target.files?.[0])} />
          <button type="button" onClick={() => input.current?.click()} className="flex items-center gap-2 self-start text-sm text-muted">
            <FileUp aria-hidden className="size-4 text-accent" />
            <span><b className="text-accent">{o.addScreenshot}</b> {o.optional}</span>
          </button>
        </>
      )}
      {error ? <p role="alert" className="text-sm font-semibold text-accent">{o.errors[error]}</p> : null}
      <button type="button" className="btn-ghost" onClick={onReplace}>{o.changeDetails}</button>
    </div>
  );
}

/** After the advance: the whole invoice, and one button to save it as a PDF. */
function InvoiceView({ order }: { order: OrderData }) {
  const { t } = useLanguage();
  const o = t.order;
  const inv = order.invoice!;
  const c = order.currency;
  return (
    <div className="flex flex-col gap-4">
      <OrderSteps step={4} />
      <div className="flex flex-col gap-1 rounded-xl bg-soft px-4 py-3 text-sm">
        <b className="flex items-center gap-2">
          <Check aria-hidden className="size-4 text-accent" />
          {o.started}
        </b>
        <span>{order.pm_name ? o.yourPm.replace("{name}", order.pm_name) : o.pmSoon}</span>
      </div>
      <div className="flex items-baseline justify-between">
        <b className="font-display text-lg">{o.invoice.replace("{no}", inv.no)}</b>
        <span className="text-sm text-muted">{shortDate(inv.date.slice(0, 10))}</span>
      </div>
      <table className="w-full text-sm">
        <tbody className="[&_td]:border-b [&_td]:border-line [&_td]:py-2">
          {inv.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.service} · {l.qty} {Number(l.qty) === 1 ? t.quote.unitOne[l.unit] : t.quote.unit[l.unit]}</td>
              <td className="text-right whitespace-nowrap tabular-nums">{cash(l.amount, c)}</td>
            </tr>
          ))}
          {Number(inv.discount) > 0 ? (
            <tr className="text-ok"><td>{o.discount}</td><td className="text-right whitespace-nowrap tabular-nums">− {cash(inv.discount, c)}</td></tr>
          ) : null}
          {Number(inv.rush) > 0 ? <tr><td>{o.rush}</td><td className="text-right whitespace-nowrap tabular-nums">{cash(inv.rush, c)}</td></tr> : null}
          <tr className="font-semibold"><td>{o.total}</td><td className="text-right whitespace-nowrap tabular-nums">{cash(order.total, c)}</td></tr>
          {inv.paid.map((p, i) => (
            <tr key={`p${i}`}>
              <td>{o.paidLine.replace("{date}", shortDate(p.date.slice(0, 10))).replace("{method}", p.method ?? "").replace("{tid}", p.tid ?? "")}</td>
              <td className="text-right whitespace-nowrap tabular-nums">{cash(p.amount, c)}</td>
            </tr>
          ))}
          <tr className="font-semibold"><td>{o.balance}</td><td className="text-right whitespace-nowrap tabular-nums">{cash(inv.balance, c)}</td></tr>
        </tbody>
      </table>
      <a href={`/invoice/${order.id}`} target="_blank" rel="noreferrer" className="btn-ghost">
        <Download aria-hidden className="size-4" />
        {o.downloadPdf}
      </a>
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
