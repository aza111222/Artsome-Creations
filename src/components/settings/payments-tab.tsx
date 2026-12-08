"use client";

import { Minus, Pencil, Plus, QrCode, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLanguage } from "@/lib/i18n";
import { openDialog, closeDialog, Collapse, d, gsap, onDialogCancel, Roll, toast, useGSAP } from "@/lib/motion";
import { clock, shiftEnd, shiftLength, type Currency, type MethodKind } from "@/lib/order";
import { PK_BANKS, PK_WALLETS, searchProviders } from "@/lib/pk-providers";
import { createClient } from "@/lib/supabase/client";

export type MethodRow = {
  id: string;
  kind: MethodKind;
  provider: string;
  account_title: string;
  account_number: string;
  currency: Currency;
  auto_confirm: boolean;
  qr_path: string | null;
  enabled: boolean;
};
export type Hours = { start: number; end: number; days: number; brk?: number; shift?: number; longest?: number };

const IBAN = /^[A-Z]{2}[0-9]{2}[A-Z0-9]{8,30}$/;
const clean = (text: string) => text.replace(/\s/g, "").toUpperCase();
// Long numbers are shortened in the list; an email or ID shows as it is.
const masked = (m: MethodRow) =>
  m.kind === "bank"
    ? `${m.account_number.slice(0, 4)} â€¢â€¢â€¢â€¢ ${m.account_number.slice(-4)}`
    : /^[0-9+ -]{8,}$/.test(m.account_number)
      ? m.account_number.replace(/^(.{4}).*(.{3})$/, "$1 â€¢â€¢â€¢â€¢ $2")
      : m.account_number;

/** Owner: the ways clients can pay the advance. */
export function PaymentsTab({ methods }: { methods: MethodRow[] }) {
  const { t } = useLanguage();
  const s = t.settings;
  const router = useRouter();
  const [editing, setEditing] = useState<MethodRow | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function toggle(m: MethodRow) {
    setBusy(m.id);
    const { error } = await createClient().rpc("save_payment_method", {
      p_id: m.id, p_kind: m.kind, p_provider: m.provider, p_title: m.account_title, p_number: m.account_number,
      p_currency: m.currency, p_auto: m.auto_confirm, p_qr: m.qr_path, p_enabled: !m.enabled,
    });
    setBusy(null);
    if (error) setMessage(s.methodErrors.unknown);
    else router.refresh();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="max-w-prose text-muted">{s.paymentsIntro}</p>
      <Collapse show={message !== null} gap={24}>
        <p role="alert" className="rounded-[10px] bg-soft p-3.5">{message}</p>
      </Collapse>

      <section className="flex flex-col gap-2.5">
        {methods.length === 0 ? <p className="rounded-[14px] border border-dashed border-line px-5 py-4 text-muted">{s.noMethods}</p> : null}
        {methods.map((m) => (
          <div key={m.id} className={`flex items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 ${m.enabled ? "" : "opacity-60"}`}>
            <span aria-hidden className="flex size-9 flex-none items-center justify-center rounded-lg bg-soft text-xs font-bold text-accent">
              {m.provider.slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate">
                {m.provider} <span className="font-normal text-muted">Â· {m.currency}</span>
              </b>
              <span className="block truncate text-sm text-muted">
                {m.account_title} Â· {masked(m)}
                {m.qr_path ? ` Â· ${s.qrAdded}` : ""}
                {m.auto_confirm ? ` Â· ${s.autoShort}` : ""}
              </span>
            </span>
            <button type="button" className="btn-icon" aria-label={s.editMethod.replace("{name}", m.provider)} title={s.editMethod.replace("{name}", m.provider)} onClick={() => setEditing(m)}>
              <Pencil aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={m.enabled}
              aria-label={s.methodOn.replace("{name}", m.provider)}
              disabled={busy === m.id}
              onClick={() => void toggle(m)}
              className="switch flex-none"
            >
              <span aria-hidden />
            </button>
          </div>
        ))}
        <button type="button" className="btn-ghost self-start" onClick={() => setEditing("new")}>
          <Plus aria-hidden className="size-4" />
          {s.addMethod}
        </button>
      </section>

      <div className="flex flex-col gap-1 rounded-[14px] bg-inset px-5 py-4 text-sm">
        <b>{s.onlineTitle}</b>
        <span className="text-muted">{s.onlineLater}</span>
      </div>

      {/* Add or change a method in a side sheet from the right, like a service. */}
      {editing ? (
        <MethodSheet
          key={editing === "new" ? "new" : editing.id}
          row={editing === "new" ? null : editing}
          onDone={(text) => {
            setEditing(null);
            setMessage(null);
            toast(text);
            router.refresh();
          }}
          onCancel={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function MethodSheet({ row, onDone, onCancel }: { row: MethodRow | null; onDone: (message: string) => void; onCancel: () => void }) {
  const { t } = useLanguage();
  const s = t.settings;
  const [kind, setKind] = useState<MethodKind>(row?.kind ?? "bank");
  const [provider, setProvider] = useState(row?.provider ?? "");
  const [title, setTitle] = useState(row?.account_title ?? "");
  const [number, setNumber] = useState(row?.account_number ?? "");
  const [currency, setCurrency] = useState<Currency>(row?.currency ?? (row?.kind === "payoneer" ? "USD" : "PKR"));
  const [auto, setAuto] = useState(row?.auto_confirm ?? kind === "bank");
  const [qr, setQr] = useState<string | null>(row?.qr_path ?? null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  // Set when a save or remove worked; the sheet slides out first, then the list updates.
  const done = useRef<string | null>(null);
  useEffect(() => {
    const dialog = sheet.current;
    openDialog(dialog);
  }, []);
  const finish = (text: string) => {
    done.current = text;
    closeDialog(sheet.current);
  };

  const list = kind === "bank" ? PK_BANKS : kind === "wallet" ? PK_WALLETS : [];
  const matches = open && list.length ? searchProviders(list, provider) : [];
  const ibanBad = kind === "bank" && number.trim() !== "" && !IBAN.test(clean(number));
  const ready = provider.trim() && title.trim() && number.trim().length >= 3 && !ibanBad;

  function pickKind(next: MethodKind) {
    setKind(next);
    if (next === "payoneer") {
      setProvider("Payoneer");
      setCurrency("USD");
    } else if (provider === "Payoneer") setProvider("");
    if (next !== "payoneer") setCurrency("PKR");
    setAuto(next === "bank");
  }

  async function uploadQr(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError(s.methodErrors.qr);
      return;
    }
    const path = `qr/${Date.now()}-${file.name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-60)}`;
    const { error: failed } = await createClient().storage.from("payment-qr").upload(path, file, { contentType: file.type });
    if (failed) setError(s.methodErrors.qr);
    else {
      setError(null);
      setQr(path);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const { error: failed } = await createClient().rpc("save_payment_method", {
      p_id: row?.id ?? null, p_kind: kind, p_provider: provider.trim(), p_title: title.trim(), p_number: number.trim(),
      p_currency: currency, p_auto: kind === "bank" && auto, p_qr: qr, p_enabled: row?.enabled ?? true,
    });
    setBusy(false);
    if (!failed) finish(row ? s.methodSaved : s.methodAdded.replace("{name}", provider.trim()));
    else setError(failed.message?.includes("invalid_iban") ? s.bankErrors.invalid : failed.code === "42501" ? s.bankErrors.not_allowed : s.methodErrors.unknown);
  }

  async function remove() {
    if (!row || busy) return;
    setBusy(true);
    const { error: failed } = await createClient().rpc("delete_payment_method", { p_id: row.id });
    setBusy(false);
    if (failed) setError(s.methodErrors.unknown);
    else finish(s.methodRemoved.replace("{name}", row.provider));
  }

  const kinds: MethodKind[] = ["bank", "wallet", "payoneer", "other"];
  return (
    <dialog tabIndex={-1}
      ref={sheet}
      className="sheet"
      aria-labelledby="method-sheet-title"
      onCancel={onDialogCancel}
      onClose={() => (done.current ? onDone(done.current) : onCancel())}
      onClick={(event) => event.target === sheet.current && closeDialog(sheet.current)}
    >
      <form onSubmit={save} className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="method-sheet-title" className="text-xl">{row ? s.editTitle : s.addMethod}</h2>
          <button type="button" className="btn-icon min-h-11 text-muted" aria-label={t.common.close} onClick={() => closeDialog(sheet.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div role="radiogroup" aria-label={s.kindLabel} className="flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => pickKind(k)}
              className={`min-h-9 rounded-full border px-3.5 text-sm font-semibold transition-colors ${kind === k ? "border-btn bg-soft text-accent" : "border-line hover:border-muted"}`}
            >
              {s.kinds[k]}
            </button>
          ))}
        </div>

        {kind !== "payoneer" ? (
          <label className="relative flex flex-col gap-1.5 font-bold">
            {kind === "bank" ? s.bankName : kind === "wallet" ? s.walletName : s.providerName}
            <input
              className="field font-normal"
              value={provider}
              maxLength={80}
              role={list.length ? "combobox" : undefined}
              aria-expanded={matches.length > 0}
              aria-autocomplete="list"
              placeholder={kind === "bank" ? s.searchBank : kind === "wallet" ? s.searchWallet : ""}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onChange={(e) => {
                setProvider(e.target.value);
                setOpen(true);
              }}
            />
            {matches.length ? (
              <ul role="listbox" className="absolute top-full right-0 left-0 z-10 mt-1 max-h-60 overflow-y-auto rounded-xl border border-line bg-card font-normal shadow-lg">
                {matches.map((m) => (
                  <li key={m} role="option" aria-selected={m === provider}>
                    <button type="button" className="w-full px-3.5 py-2.5 text-left text-sm hover:bg-soft" onMouseDown={(e) => e.preventDefault()} onClick={() => { setProvider(m); setOpen(false); }}>
                      {m}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </label>
        ) : null}

        <label className="flex flex-col gap-1.5 font-bold">
          {s.accountTitle}
          <input className="field font-normal" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1.5 font-bold">
          {kind === "bank" ? s.iban : kind === "wallet" ? s.walletNumber : kind === "payoneer" ? s.payoneerId : s.accountNumber}
          <input className="field font-normal" value={number} maxLength={60} aria-invalid={ibanBad} onChange={(e) => setNumber(e.target.value)} />
          {kind === "bank" ? <span className="text-sm font-normal text-muted">{s.ibanHint}</span> : null}
        </label>
        {ibanBad ? <p className="text-sm font-semibold text-accent">{s.bankErrors.invalid}</p> : null}

        {kind === "other" ? (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 font-bold">{s.currencyLabel}</legend>
            <div className="flex gap-2">
              {(["PKR", "USD"] as const).map((c) => (
                <label key={c} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3.5 ${currency === c ? "border-btn bg-soft" : "border-line"}`}>
                  <input type="radio" name="currency" className="size-4 accent-[var(--btn)]" checked={currency === c} onChange={() => setCurrency(c)} />
                  {c}
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="text-sm text-muted">{s.currencyIs.replace("{c}", currency)}</p>
        )}

        {kind === "bank" ? (
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--btn)]" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            <span>
              <b>{s.autoLabel}</b>
              <span className="block text-muted">{s.autoHint}</span>
            </span>
          </label>
        ) : null}

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-dashed border-line px-4 py-3 text-sm text-muted hover:border-muted">
          <QrCode aria-hidden className="size-5 text-accent" />
          <span className="flex-1">{qr ? s.qrAdded : s.qrUpload}</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void uploadQr(e.target.files?.[0])} />
        </label>

        {error ? (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
            <TriangleAlert aria-hidden className="size-4" />
            {error}
          </p>
        ) : null}
        {/* Same footer as the service sheet: remove on the left, cancel and save on the right. */}
        <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
          {row ? (
            <button type="button" className="mr-auto min-h-11 text-sm font-semibold text-danger underline underline-offset-2" disabled={busy} onClick={() => void remove()}>
              {s.removeMethod}
            </button>
          ) : (
            <span className="mr-auto" />
          )}
          <button type="button" className="btn-ghost btn-compact" onClick={() => closeDialog(sheet.current)}>{t.quote.approve.cancel}</button>
          <button type="submit" className="btn btn-compact" disabled={!ready || busy} aria-busy={busy}>{row ? s.saveMethod : s.addMethod}</button>
        </div>
      </form>
    </dialog>
  );
}

const DAYS = [0, 1, 2, 3, 4, 5, 6];
export function WorkHoursForm({ hours, onSaved }: { hours: Hours; onSaved: () => void }) {
  const { t } = useLanguage();
  const s = t.settings;
  const [start, setStart] = useState(Number(hours.start));
  const [length, setLength] = useState(shiftLength(Number(hours.start), Number(hours.end)));
  const [days, setDays] = useState(Number(hours.days));
  const [brk, setBrk] = useState(Number(hours.brk ?? 1));
  const [shift, setShift] = useState(Number(hours.shift ?? shiftLength(Number(hours.start), Number(hours.end))));
  // Someone's own longer shift (from Kharcha): the office may not be shorter than that.
  const longestOwn = Number(hours.longest ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<false | true | "short">(false);
  // Owner picks the start and how many hours; the end is worked out (may be the next day).
  const maxLength = start === 0 ? 24 : 23;
  const { end, nextDay } = shiftEnd(start, Math.min(length, maxLength));
  const ok = days > 0;
  const ends = clock(end);
  const label = (h: number) => `${clock(h).hour}:00 ${clock(h).half}`;
  // Which way the numbers roll: more hours = forward (up), fewer = back (down).
  const [dir, setDir] = useState<"up" | "down">("up");
  const minLength = Math.max(1, Math.ceil(Math.max(shift, longestOwn)));
  const step = (by: number) => {
    setDir(by > 0 ? "up" : "down");
    setLength(Math.min(maxLength, Math.max(minLength, Math.min(length, maxLength) + by)));
  };
  // A longer shift than the office opens the office longer too (closing moves later).
  const changeShift = (v: number) => {
    setShift(v);
    if (v > length) {
      setDir("up");
      setLength(Math.min(maxLength, Math.ceil(v)));
    }
    if (brk >= v) setBrk(Math.max(0, v - 1));
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    const db = createClient();
    const [one, two] = await Promise.all([
      db.rpc("save_work_hours", { p_start: start, p_end: end, p_days: days }),
      db.rpc("save_shift", { p_shift: shift, p_break: brk }),
    ]);
    const failed = one.error ?? two.error;
    setBusy(false);
    setError(failed ? (failed.message?.includes("office_too_short") ? "short" : true) : false);
    if (!failed) onSaved();
  }

  const hourOptions = Array.from({ length: 25 }, (_, h) => h);
  return (
    // The section heading already says "Office hours", so the card has no title of its own.
    <div className="flex flex-col gap-4">
      <p className="max-w-prose text-muted">{s.hoursHint}</p>
      <form onSubmit={save} className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5">
        <div className="flex flex-col gap-0.5">
          <b>{s.officeTitle}</b>
          <span className="text-sm text-muted">{s.officeHint}</span>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={s.hoursDays}>
          {DAYS.map((d) => {
            const on = (days & (1 << d)) !== 0;
            return (
              <button key={d} type="button" aria-pressed={on} onClick={() => setDays(days ^ (1 << d))}
                className={`day-pill min-h-9 min-w-12 rounded-full border px-3 text-sm font-semibold ${on ? "border-btn bg-soft text-accent" : "border-line text-muted"}`}>
                {s.dayNames[d]}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            {s.hoursFrom}
            <select className="field !min-h-10 !w-auto" value={start} onChange={(e) => setStart(Number(e.target.value))}>
              {hourOptions.slice(0, 24).map((h) => <option key={h} value={h}>{label(h)}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-2 text-sm">
            <span id="shift-length">{s.hoursLength}</span>
            <div role="group" aria-labelledby="shift-length" className="inline-flex items-center rounded-[10px] border border-line bg-card">
              <button type="button" className="inline-flex size-10 items-center justify-center rounded-l-[10px] text-muted hover:text-text disabled:opacity-40"
                aria-label={s.hoursLess} disabled={length <= minLength} onClick={() => step(-1)}>
                <Minus aria-hidden className="size-4" />
              </button>
              <output aria-live="polite" className="min-w-10 text-center font-semibold tabular-nums">
                <Roll value={Math.min(length, maxLength)} dir={dir} />
              </output>
              <button type="button" className="inline-flex size-10 items-center justify-center rounded-r-[10px] text-muted hover:text-text disabled:opacity-40"
                aria-label={s.hoursMore} disabled={length >= maxLength} onClick={() => step(1)}>
                <Plus aria-hidden className="size-4" />
              </button>
            </div>
          </div>
          <span className="text-sm">
            {s.hoursEnds}{" "}
            {/* Only the part that changes rolls: the hour, and AM/PM when it flips. */}
            <b className="inline-flex items-baseline tabular-nums">
              <Roll value={ends.hour} dir={dir} />
              <span>:00&nbsp;</span>
              <Roll value={ends.half} dir={dir} />
            </b>
            <NextDay show={nextDay || end === 24} text={s.nextDay} />
          </span>
          <span className="text-sm text-muted">PKT</span>
        </div>
        {length <= minLength && minLength > 1 ? (
          <p className="-mt-2 text-sm text-muted">{s.officeMin.replace("{h}", String(minLength))}</p>
        ) : null}
        {/* One person's shift (break included): paid; orders count only shift âˆ’ break. */}
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex flex-col gap-0.5">
            <b>{s.shiftTitle}</b>
            <span className="text-sm text-muted">{s.shiftHint}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
            <HourStepper label={s.shiftLength} value={shift} min={Math.max(1, brk + 0.5)} max={23} step={0.5} onChange={changeShift} />
            <HourStepper label={s.hoursBreak} value={brk} min={0} max={Math.min(8, shift - 0.5)} step={0.5} onChange={setBrk} />
            <span>
              = <b className="tabular-nums">{s.workHoursDay.replace("{h}", String(Math.max(shift - brk, 0)))}</b>
            </span>
          </div>
          <span className="text-sm text-muted">{s.hoursBreakHint}</span>
        </div>
        {!ok || error ? <p role="alert" className="text-sm font-semibold text-accent">{error === "short" ? s.officeMin.replace("{h}", String(minLength)) : error ? s.methodErrors.unknown : s.hoursBad}</p> : null}
        <button type="submit" className="btn-ghost self-start" disabled={!ok || busy}>{s.saveHours}</button>
      </form>
    </div>
  );
}

/** âˆ’ value + for hours (rolls up or down like the office hours). */
function HourStepper({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const [dir, setDir] = useState<"up" | "down">("up");
  const id = useId();
  const go = (by: number) => (setDir(by > 0 ? "up" : "down"), onChange(Math.min(max, Math.max(min, value + by))));
  return (
    <div className="flex items-center gap-2">
      <span id={id}>{label}</span>
      <div role="group" aria-labelledby={id} className="inline-flex items-center rounded-[10px] border border-line bg-card">
        <button type="button" className="inline-flex size-10 items-center justify-center rounded-l-[10px] text-muted hover:text-text disabled:opacity-40"
          aria-label={`${label} âˆ’`} disabled={value <= min} onClick={() => go(-step)}>
          <Minus aria-hidden className="size-4" />
        </button>
        <output aria-live="polite" className="min-w-10 text-center font-semibold tabular-nums">
          <Roll value={value} dir={dir} />
        </output>
        <button type="button" className="inline-flex size-10 items-center justify-center rounded-r-[10px] text-muted hover:text-text disabled:opacity-40"
          aria-label={`${label} +`} disabled={value >= max} onClick={() => go(step)}>
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Small "next day" tag that pops in and out instead of appearing at once. */
function NextDay({ show, text }: { show: boolean; text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      if (first.current) {
        first.current = false;
        gsap.set(el, { autoAlpha: show ? 1 : 0, scale: show ? 1 : 0.8 });
        return;
      }
      gsap.to(el, show
        ? { autoAlpha: 1, scale: 1, duration: d(0.25), ease: "back.out(2)", overwrite: true }
        : { autoAlpha: 0, scale: 0.8, duration: d(0.15), ease: "power2.in", overwrite: true });
    },
    { dependencies: [show] },
  );
  return (
    <span ref={ref} aria-hidden={!show} className="ml-1.5 inline-block rounded-full bg-soft px-2 py-0.5 text-xs font-semibold text-accent">
      {text}
    </span>
  );
}
