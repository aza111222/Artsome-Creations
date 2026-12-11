"use client";

import { AppWindow, ChevronDown, Home, Info, Minus, Monitor, Plus, Receipt, TriangleAlert, X, Zap, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLanguage } from "@/lib/i18n";
import { openDialog, closeDialog, Collapse, onDialogCancel, Roll, toast } from "@/lib/motion";
import { contractEnded, monthDays, monthlyRs, rs, type Expense, type ExpenseKind, type Every, type HourCost, type Member, type PayType } from "@/lib/costs";
import { memberDay, memberDays, memberMonthHours, type Shift } from "@/lib/office";
import { parseMoney } from "@/lib/rates";
import { createClient } from "@/lib/supabase/client";
import { Flash } from "@/components/flash";

export type Staff = { id: string; name: string };
/** The four non-productive numbers of the productivity card. */
const NONPROD = ["leave", "equipment", "idle", "meeting"] as const;
type NonProd = (typeof NONPROD)[number];
const KIND_ICON: Record<ExpenseKind, LucideIcon> = { rent: Home, bills: Zap, software: AppWindow, equipment: Monitor, other: Receipt };
const fill = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), text);
const dayCount = (mask: number) => [0, 1, 2, 3, 4, 5, 6].filter((d) => (mask & (1 << d)) !== 0).length;
const dateText = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Owner: monthly costs + team -> cost of one studio work hour. */
export function CostsTab({ expenses, team, cost, staff, shifts }: { expenses: Expense[]; team: Member[]; cost: HourCost; staff: Staff[]; shifts: Shift[] }) {
  const { t } = useLanguage();
  const c = t.settings.costs;
  const router = useRouter();
  const [sheet, setSheet] = useState<{ type: "cost"; row: Expense | null } | { type: "person"; row: Member | null } | null>(null);
  const counted = (m: Member) => m.pay_type !== "freelancer" && !contractEnded(m.contract_until);
  const pay = team.filter(counted).reduce((s, m) => s + (m.salary_pkr ?? 0), 0);
  const done = (text: string) => {
    setSheet(null);
    toast(text);
    router.refresh();
  };
  // Productivity: the four non-productive hours (typed for now), opened from the card.
  const [nonprodOpen, setNonprodOpen] = useState(false);
  const [savingNonprod, setSavingNonprod] = useState(false);
  const [nonprod, setNonprod] = useState<Record<NonProd, string>>({
    leave: String(cost.nonproductive?.leave ?? 0),
    equipment: String(cost.nonproductive?.equipment ?? 0),
    idle: String(cost.nonproductive?.idle ?? 0),
    meeting: String(cost.nonproductive?.meeting ?? 0),
  });
  async function saveNonprod() {
    if (savingNonprod) return;
    setSavingNonprod(true);
    const values = Object.fromEntries(NONPROD.map((k) => [k, parseMoney(nonprod[k]) ?? -1]));
    const { error } = await createClient().rpc("save_productivity", { p: values });
    setSavingNonprod(false);
    toast(error ? c.nonprodBad : c.nonprodSaved);
    if (!error) router.refresh();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="max-w-prose text-muted">{c.intro}</p>

      {/* The answer first: one number, then how it was made. */}
      <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="flex flex-col gap-1">
            {/* No artists yet: show what an open office hour costs instead of a dash. */}
            <span className="flex items-center gap-1.5 text-sm text-muted">
              {cost.per_hour == null ? c.officeHourLabel : c.hourLabel}
              <InfoTip text={`${c.splitHint} ${c.estimate}`} label={c.howItWorks} />
            </span>
            <b className="font-display text-4xl tabular-nums">
              <Flash value={cost.per_hour ?? cost.per_office_hour ?? 0}>{rs(cost.per_hour ?? cost.per_office_hour ?? 0)}</Flash>
            </b>
          </div>
          {cost.per_hour != null ? (
            <span className="text-sm text-muted tabular-nums sm:w-64 sm:text-right">
              <Flash value={`${cost.total}-${cost.hours}`}>
                {fill(c.formula, { total: rs(cost.total), hours: String(cost.hours) })}
              </Flash>
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
          <Stat label={c.statCosts} value={<Flash value={cost.costs}>{rs(cost.costs)}</Flash>} />
          <Stat label={c.statPay} value={<Flash value={cost.salaries ?? cost.artist_pay + cost.other_pay}>{rs(cost.salaries ?? cost.artist_pay + cost.other_pay)}</Flash>} />
          <Stat
            label={c.statProductive}
            value={
              <Flash value={`${cost.hours}/${cost.hours_scheduled ?? cost.hours}`}>
                {`${cost.hours} / ${cost.hours_scheduled ?? cost.hours} h`}
              </Flash>
            }
          />
        </div>
        {cost.missing_rate ? (
          <p className="flex items-start gap-1.5 text-sm font-semibold text-accent">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
            {c.missingRate}
          </p>
        ) : null}
        {/* Productivity: productive hours out of the scheduled ones, with the four numbers behind it. */}
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <button
            type="button"
            className="flex items-center justify-between gap-3 text-left"
            aria-expanded={nonprodOpen}
            onClick={() => setNonprodOpen(!nonprodOpen)}
          >
            <span className="text-sm text-muted">{c.utilization}</span>
            <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
              <Flash value={cost.utilization_pct ?? "—"}>
                {cost.utilization_pct == null ? "—" : `${cost.utilization_pct} %`}
              </Flash>
              <ChevronDown aria-hidden className={`size-4 transition-transform ${nonprodOpen ? "rotate-180" : ""}`} />
            </span>
          </button>
          {/* A thin 4px bar under the label, filled by the productive share. */}
          <span aria-hidden className="h-1 w-full overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-btn" style={{ width: `${Math.min(Math.max(cost.utilization_pct ?? 0, 0), 100)}%` }} />
          </span>
          <Collapse show={nonprodOpen} gap={12}>
            <div className="flex flex-col gap-2.5 rounded-[10px] bg-inset p-3">
              <span className="text-xs text-muted">{c.nonprodHint}</span>
              <div className="grid grid-cols-2 gap-2.5">
                {NONPROD.map((k) => (
                  <label key={k} className="flex flex-col gap-1">
                    <span className="text-xs text-muted">{c.nonprod[k]}</span>
                    <input
                      className="field !bg-card tabular-nums"
                      inputMode="decimal"
                      aria-label={c.nonprod[k]}
                      value={nonprod[k]}
                      onChange={(e) => setNonprod({ ...nonprod, [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <button type="button" className="btn btn-compact self-start" disabled={savingNonprod} onClick={() => void saveNonprod()}>
                {c.save}
              </button>
            </div>
          </Collapse>
        </div>
        {/* The whole month in one number: costs + every salary (owner, 8 Dec). */}
        <p className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-4">
          <span className="text-sm text-muted">{c.allIn}</span>
          <b className="font-display text-xl tabular-nums">
            <Flash value={cost.total}>{rs(cost.total)}</Flash>
          </b>
        </p>
      </section>

      <section className="flex flex-col gap-2.5">
        <h3 className="text-lg">{c.costsTitle}</h3>
        {expenses.length === 0 ? <p className="rounded-[14px] border border-dashed border-line px-5 py-4 text-muted">{c.noCosts}</p> : null}
        <ul className="-mx-2 flex flex-col">
          {expenses.map((e) => {
            const Icon = KIND_ICON[e.kind];
            const month = monthlyRs(e, cost.usd_rate, cost.days);
            const odd = e.currency === "USD" || e.every !== "month";
            const often = c.everyShort[e.every];
            return (
              <li key={e.id}>
                <button type="button" onClick={() => setSheet({ type: "cost", row: e })} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-left transition-colors hover:bg-soft">
                  <span aria-hidden className="flex size-9 flex-none items-center justify-center rounded-lg bg-inset text-muted">
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-semibold">{e.name}</b>
                    <span className="block truncate text-sm text-muted">
                      {c.kinds[e.kind]}
                      {odd ? ` · ${e.currency === "USD" ? `$${e.amount.toLocaleString("en-US")}` : rs(e.amount)} ${often}` : ""}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">
                    <Flash value={month == null ? "—" : month}>{month == null ? "—" : rs(month)}</Flash>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="btn-ghost btn-compact" onClick={() => setSheet({ type: "cost", row: null })}>
            <Plus aria-hidden className="size-4" />
            {c.addCost}
          </button>
          <span className="tabular-nums">
            <span className="text-muted">{c.total}</span>{" "}
            <b><Flash value={cost.costs}>{rs(cost.costs)}</Flash></b>
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h3 className="text-lg">{c.teamTitle}</h3>
        {team.length === 0 ? <p className="rounded-[14px] border border-dashed border-line px-5 py-4 text-muted">{c.noTeam}</p> : null}
        <ul className="-mx-2 flex flex-col">
          {team.map((m) => {
            const ended = contractEnded(m.contract_until);
            const day = memberDay(m, shifts);
            const days = memberDays(m, shifts);
            const where = day.shift ? day.shift.name : c.flexible;
            const hours = fill(c.rowHours, { work: day.work, days, h: memberMonthHours(m, shifts) });
            const line =
              m.pay_type === "freelancer"
                ? c.rowFreelancer
                : ended
                  ? fill(c.rowEnded, { date: dateText(m.contract_until!) })
                  : [m.pay_type === "contract" ? fill(c.rowContract, { date: dateText(m.contract_until!) }) : null, m.is_artist ? `${where} · ${hours}` : `${where} · ${c.rowNotArtist}`]
                      .filter(Boolean)
                      .join(" · ");
            const lit = m.is_artist && counted(m);
            return (
              <li key={m.id}>
                <button type="button" onClick={() => setSheet({ type: "person", row: m })}
                  className={`flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-left transition-colors hover:bg-soft ${ended ? "opacity-60" : ""}`}>
                  <span aria-hidden className={`flex size-9 flex-none items-center justify-center rounded-full text-sm font-bold ${lit ? "bg-soft text-accent" : "bg-inset text-muted"}`}>
                    {m.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-semibold">
                      {m.name}
                      {m.job ? <span className="font-normal text-muted"> · {m.job}</span> : null}
                    </b>
                    <span className="block text-sm text-muted tabular-nums">{line}</span>
                  </span>
                  <span className="font-semibold tabular-nums">
                    <Flash value={m.pay_type === "freelancer" ? -1 : (m.salary_pkr ?? 0)}>
                      {m.pay_type === "freelancer" ? c.perOrder : rs(m.salary_pkr ?? 0)}
                    </Flash>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="btn-ghost btn-compact" onClick={() => setSheet({ type: "person", row: null })}>
            <Plus aria-hidden className="size-4" />
            {c.addPerson}
          </button>
          <span className="tabular-nums">
            <span className="text-muted">{c.total}</span>{" "}
            <b><Flash value={pay}>{rs(pay)}</Flash></b>
          </span>
        </div>
      </section>

      {sheet?.type === "cost" ? (
        <CostSheet key={sheet.row?.id ?? "new"} row={sheet.row} usdRate={cost.usd_rate} officeDays={cost.days} onDone={done} onCancel={() => setSheet(null)} />
      ) : null}
      {sheet?.type === "person" ? (
        <PersonSheet key={sheet.row?.id ?? "new"} row={sheet.row} cost={cost} staff={staff} shifts={shifts} onDone={done} onCancel={() => setSheet(null)} />
      ) : null}
    </div>
  );
}

function InfoTip({ text, label }: { text: string; label: string }) {
  return (
    <span className="has-tip inline-flex" data-tip={text}>
      <button type="button" aria-label={label} className="inline-flex size-5 items-center justify-center rounded-full text-muted hover:text-text">
        <Info aria-hidden className="size-4" />
      </button>
    </span>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="text-muted">{label}</span>
      <b className="font-semibold tabular-nums">{value}</b>
    </span>
  );
}

function Pills<T extends string>({ label, items, value, onChange }: { label: string; items: { key: T; text: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((x) => (
        <button key={x.key} type="button" role="radio" aria-checked={value === x.key} onClick={() => onChange(x.key)}
          className={`min-h-9 rounded-full border px-3.5 text-sm font-semibold transition-colors ${value === x.key ? "border-btn bg-soft text-accent" : "border-line hover:border-muted"}`}>
          {x.text}
        </button>
      ))}
    </div>
  );
}

function Stepper({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const [dir, setDir] = useState<"up" | "down">("up");
  const id = useId();
  const go = (by: number) => {
    setDir(by > 0 ? "up" : "down");
    onChange(Math.min(max, Math.max(min, Math.round((value + by) * 10) / 10)));
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-bold" id={id}>{label}</span>
      <div role="group" aria-labelledby={id} className="inline-flex items-center self-start rounded-[10px] border border-line bg-card">
        <button type="button" className="inline-flex size-10 items-center justify-center rounded-l-[10px] text-muted hover:text-text disabled:opacity-40" aria-label={`${label} −`} disabled={value <= min} onClick={() => go(-step)}>
          <Minus aria-hidden className="size-4" />
        </button>
        <output aria-live="polite" className="min-w-10 text-center font-semibold tabular-nums"><Roll value={value} dir={dir} /></output>
        <button type="button" className="inline-flex size-10 items-center justify-center rounded-r-[10px] text-muted hover:text-text disabled:opacity-40" aria-label={`${label} +`} disabled={value >= max} onClick={() => go(step)}>
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Right side sheet with the app's usual footer: remove (left) | cancel | save. */
function Sheet({ title, remove, busy, ready, error, onSave, onRemove, onClosed, children }: {
  title: string; remove: string | null; busy: boolean; ready: boolean; error: string | null;
  onSave: (close: () => void) => void; onRemove: (close: () => void) => void; onClosed: () => void; children: ReactNode;
}) {
  const { t } = useLanguage();
  const c = t.settings.costs;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    openDialog(ref.current);
  }, []);
  const close = () => closeDialog(ref.current);
  return (
    <dialog tabIndex={-1} ref={ref} className="sheet" aria-label={title} onCancel={onDialogCancel} onClose={onClosed}
      onClick={(e) => e.target === ref.current && close()}>
      <form onSubmit={(e: FormEvent) => (e.preventDefault(), ready && !busy && onSave(close))} className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl">{title}</h2>
          <button type="button" className="btn-icon min-h-11 text-muted" aria-label={t.common.close} onClick={close}>
            <X aria-hidden className="size-5" />
          </button>
        </div>
        {children}
        <Collapse show={error !== null} gap={20}>
          <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
            <TriangleAlert aria-hidden className="size-4" />
            {error}
          </p>
        </Collapse>
        <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
          {remove ? (
            <button type="button" className="mr-auto min-h-11 text-sm font-semibold text-danger underline underline-offset-2" disabled={busy} onClick={() => onRemove(close)}>
              {remove}
            </button>
          ) : (
            <span className="mr-auto" />
          )}
          <button type="button" className="btn-ghost btn-compact" onClick={close}>{c.cancel}</button>
          <button type="submit" className="btn btn-compact" disabled={!ready || busy} aria-busy={busy}>{c.save}</button>
        </div>
      </form>
    </dialog>
  );
}

/** Runs a save or remove, then lets the sheet slide out before the list updates. */
function useAction(onDone: (text: string) => void, fallback: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const result = useRef<string | null>(null);
  async function run(call: () => PromiseLike<{ error: { message?: string } | null }>, ok: string, close: () => void, bad = fallback) {
    setBusy(true);
    setError(null);
    const { error: failed } = await call();
    setBusy(false);
    if (failed) return setError(failed.message?.includes("invalid") ? bad : fallback);
    result.current = ok;
    close();
  }
  const closed = (cancel: () => void) => (result.current ? onDone(result.current) : cancel());
  return { busy, error, run, closed };
}

function CostSheet({ row, usdRate, officeDays, onDone, onCancel }: { row: Expense | null; usdRate: number | null; officeDays: number; onDone: (t: string) => void; onCancel: () => void }) {
  const { t } = useLanguage();
  const c = t.settings.costs;
  const [name, setName] = useState(row?.name ?? "");
  const [kind, setKind] = useState<ExpenseKind>(row?.kind ?? "bills");
  const [amount, setAmount] = useState(row ? String(row.amount) : "");
  const [currency, setCurrency] = useState<"PKR" | "USD">(row?.currency ?? "PKR");
  const [every, setEvery] = useState<Every>(row?.every ?? "month");
  const act = useAction(onDone, c.errors.unknown);
  const value = parseMoney(amount);
  const ready = name.trim() !== "" && value !== null && value > 0;
  const month = ready ? monthlyRs({ amount: value!, currency, every }, usdRate, officeDays) : null;
  const kinds = (Object.keys(c.kinds) as ExpenseKind[]).map((k) => ({ key: k, text: c.kinds[k] }));
  const db = createClient();

  return (
    <Sheet
      title={row ? c.editCost : c.addCost}
      remove={row ? c.removeCost : null}
      busy={act.busy}
      ready={ready}
      error={act.error}
      onClosed={() => act.closed(onCancel)}
      onSave={(close) =>
        void act.run(() => db.rpc("save_expense", { p: { id: row?.id ?? null, name: name.trim(), kind, amount: value, currency, every } }), c.saved, close, c.errors.invalid)
      }
      onRemove={(close) => row && void act.run(() => db.rpc("delete_expense", { p_id: row.id }), c.removed, close)}
    >
      <label className="flex flex-col gap-1.5 font-bold">
        {c.name}
        <input className="field font-normal" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{c.kind}</span>
        <Pills label={c.kind} items={kinds} value={kind} onChange={setKind} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-40 flex-1 flex-col gap-1.5 font-bold">
          {c.amount}
          <span className="relative">
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-normal text-muted">{currency === "USD" ? "$" : "Rs"}</span>
            <input className="field !pl-10 font-normal tabular-nums" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </span>
        </label>
        <div className="pb-1">
          <Pills label={t.settings.currencyLabel} items={[{ key: "PKR", text: "PKR" }, { key: "USD", text: "USD" }]} value={currency} onChange={setCurrency} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{c.howOften}</span>
        <Pills label={c.howOften} items={(["month", "week", "day", "year"] as const).map((k) => ({ key: k, text: c.every[k] }))} value={every} onChange={setEvery} />
      </div>
      <p className="rounded-[10px] bg-inset px-4 py-3 text-sm">
        {c.eachMonth} <b className="tabular-nums">{month == null ? "—" : rs(month)}</b>
        {ready && (currency === "USD" || every === "year") && month != null ? (
          <span className="text-muted">
            {" "}
            ({currency === "USD" ? `$${value} × Rs ${usdRate}` : rs(value!)}
            {every === "year" ? " ÷ 12" : ""})
          </span>
        ) : null}
      </p>
      {currency === "USD" && usdRate == null ? <p className="text-sm font-semibold text-accent">{c.missingRate}</p> : null}
    </Sheet>
  );
}


function PersonSheet({ row, cost, staff, shifts, onDone, onCancel }: { row: Member | null; cost: HourCost; staff: Staff[]; shifts: Shift[]; onDone: (t: string) => void; onCancel: () => void }) {
  const { t } = useLanguage();
  const c = t.settings.costs;
  const [name, setName] = useState(row?.name ?? "");
  const [job, setJob] = useState(row?.job ?? "");
  const [type, setType] = useState<PayType>(row?.pay_type ?? "fixed");
  const [salary, setSalary] = useState(row?.salary_pkr ? row.salary_pkr.toLocaleString("en-US") : "");
  const [artist, setArtist] = useState(row?.is_artist ?? true);
  const [until, setUntil] = useState(row?.contract_until ?? "");
  // Waqt: one of the studio's shifts, or Flexible (any time, own hours a day).
  const [shiftId, setShiftId] = useState<string | null>(row ? row.shift_id : (shifts[0]?.id ?? null));
  // A person with their own deal (7 h, no break): only then are hours and break written by hand.
  const [own, setOwn] = useState(row != null && row.shift_id != null && row.work_hours != null);
  const [hours, setHours] = useState(row?.work_hours ?? 8);
  const [brk, setBrk] = useState(row?.work_break ?? 0);
  const [days, setDays] = useState(row?.days_per_week ?? 5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pay = parseMoney(salary);
  const freelancer = type === "freelancer";
  const shift = shifts.find((s) => s.id === shiftId) ?? null;
  const flex = !shift;
  const dayHours = flex || own ? hours : shift!.hours;
  const dayBreak = flex ? 0 : own ? brk : shift!.break_hours;
  const work = Math.max(dayHours - dayBreak, 0);
  const member = { shift_id: shiftId, work_hours: flex || own ? dayHours : null, work_break: flex ? 0 : own ? dayBreak : null, days_per_week: flex ? days : null };
  const month = memberMonthHours(member, shifts);
  const ready =
    name.trim() !== "" &&
    (freelancer || (pay !== null && pay > 0)) &&
    (type !== "contract" || until !== "") &&
    (freelancer || work > 0);
  const profile = staff.find((s) => s.name.toLowerCase() === name.trim().toLowerCase())?.id ?? null;
  const db = createClient();

  async function save(close: () => void) {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const { error: failed } = await db.rpc("save_team_member", {
      p: {
        id: row?.id ?? null, profile_id: profile, name: name.trim(), job: job.trim() || null, pay_type: type,
        salary: freelancer ? null : pay, artist: freelancer ? true : artist, until: type === "contract" ? until : null,
        shift_id: freelancer ? null : shiftId,
        work_hours: freelancer ? null : flex ? hours : own ? hours : null,
        work_break: freelancer ? null : flex ? 0 : own ? brk : null,
        days: freelancer || !flex ? null : days,
      },
    });
    setBusy(false);
    if (failed) return setError(failed.message?.includes("invalid") ? c.errors.invalidMember : c.errors.unknown);
    onDone(c.saved);
    close();
  }

  async function remove(close: () => void) {
    if (!row || busy) return;
    setBusy(true);
    setError(null);
    const { error: failed } = await db.rpc("delete_team_member", { p_id: row.id });
    setBusy(false);
    if (failed) return setError(c.errors.unknown);
    onDone(c.removed);
    close();
  }

  return (
    <Sheet
      title={row ? c.editPerson : c.addPerson}
      remove={row ? c.removePerson : null}
      busy={busy}
      ready={ready}
      error={error}
      onClosed={onCancel}
      onSave={(close) => void save(close)}
      onRemove={(close) => void remove(close)}
    >
      <label className="flex flex-col gap-1.5 font-bold">
        {c.who}
        <input className="field font-normal" value={name} maxLength={80} list="team-staff" onChange={(e) => setName(e.target.value)} />
        <datalist id="team-staff">
          {staff.map((s) => <option key={s.id} value={s.name} />)}
        </datalist>
        <span className="text-sm font-normal text-muted">{c.whoHint}</span>
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        {c.job}
        <input className="field font-normal" value={job} maxLength={40} placeholder={c.jobHint} onChange={(e) => setJob(e.target.value)} />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{c.payType}</span>
        <Pills label={c.payType} items={(["fixed", "contract", "freelancer"] as const).map((k) => ({ key: k, text: c.payTypes[k] }))} value={type} onChange={setType} />
        {freelancer ? <span className="text-sm text-muted">{c.freelancerHint}</span> : null}
      </div>
      {type === "contract" ? (
        <label className="flex flex-col gap-1.5 font-bold">
          {c.until}
          <input type="date" className="field font-normal" value={until} onChange={(e) => setUntil(e.target.value)} />
          <span className="text-sm font-normal text-muted">{c.untilHint}</span>
        </label>
      ) : null}
      {!freelancer ? (
        <>
          <label className="flex flex-col gap-1.5 font-bold">
            {c.salary}
            <span className="relative">
              <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-normal text-muted">Rs</span>
              <input className="field !pl-10 font-normal tabular-nums" inputMode="numeric" value={salary} onChange={(e) => setSalary(e.target.value)} />
            </span>
          </label>
          <div className="flex items-start gap-3">
            <button type="button" role="switch" aria-checked={artist} aria-labelledby="artist-label" className="switch mt-0.5 flex-none" onClick={() => setArtist(!artist)}>
              <span aria-hidden />
            </button>
            <span>
              <b id="artist-label">{c.artist}</b>
              <span className="block text-sm text-muted">{c.artistHint}</span>
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-bold">{c.time}</span>
            <Pills
              label={c.time}
              value={flex ? "flex" : shiftId ?? "flex"}
              onChange={(v) => { setShiftId(v === "flex" ? null : v); setOwn(false); }}
              items={[...shifts.map((s) => ({ key: s.id, text: s.name })), { key: "flex", text: c.flexible }]}
            />
            <span className="text-sm text-muted">{c.timeHint}</span>
          </div>
          {flex ? (
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <Stepper label={c.hoursDay} value={hours} min={1} max={23} onChange={setHours} />
              <Stepper label={c.days} value={days} min={1} max={7} onChange={setDays} />
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <button type="button" role="switch" aria-checked={own} aria-labelledby="own-label" className="switch mt-0.5 flex-none" onClick={() => setOwn(!own)}>
                  <span aria-hidden />
                </button>
                <span>
                  <b id="own-label">{c.ownHours}</b>
                  <span className="block text-sm text-muted">{c.ownHoursHint}</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                {own ? (
                  <>
                    <Stepper label={c.hoursDay} value={hours} min={1} max={23} step={0.5} onChange={(v) => { setHours(v); if (brk >= v) setBrk(Math.max(0, v - 1)); }} />
                    <Stepper label={c.hoursBreak} value={brk} min={0} max={8} step={0.5} onChange={setBrk} />
                  </>
                ) : (
                  <span className="text-sm text-muted tabular-nums">{fill(c.fromShift, { hours: shift!.hours, brk: shift!.break_hours, work: shift!.hours - shift!.break_hours })}</span>
                )}
              </div>
            </>
          )}
          {artist ? (
            <p className="flex flex-col gap-0.5 rounded-[10px] bg-inset px-4 py-3 text-sm tabular-nums">
              <b>{fill(c.monthHours, { h: month })}</b>
              <span className="text-muted">{fill(c.monthHoursWhy, { work, days: flex ? days : dayCount(shift!.days) })}</span>
            </p>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}
