"use client";

import { Moon, Plus, Sun, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { useLanguage } from "@/lib/i18n";
import { openDialog, closeDialog, onDialogCancel, Roll, toast } from "@/lib/motion";
import { clock, shiftEnd } from "@/lib/order";
import { officeDays, officeMinutesWeek, type Shift } from "@/lib/office";
import type { HourCost } from "@/lib/costs";
import { createClient } from "@/lib/supabase/client";

const fill = (text: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, String(v)), text);

/** "9:00 AM" for 9 and "9:30 PM" for 21.5. */
const at = (h: number) => {
  const c = clock(Math.floor(h));
  return `${c.hour}:${h % 1 === 0 ? "00" : "30"} ${c.half}`;
};

const span = (s: Shift, nextDay: string) => {
  const { end, nextDay: late } = shiftEnd(s.start, s.hours);
  return `${at(s.start)} – ${at(end)}${late ? ` ${nextDay}` : ""}`;
};

/**
 * Studio settings -> Shifts (owner, 8 Dec). The studio's open time is whatever the shifts add up to;
 * nothing is written twice. A person picks one of these in Costs -> Team, or is Flexible.
 */
export function ShiftsTab({ shifts, cost }: { shifts: Shift[]; cost: HourCost }) {
  const { t } = useLanguage();
  const s = t.settings.shifts;
  const router = useRouter();
  const [sheet, setSheet] = useState<{ row: Shift | null } | null>(null);
  const done = (text: string) => {
    setSheet(null);
    toast(text);
    startTransition(() => router.refresh());
  };
  const openHours = Math.round(((officeMinutesWeek(shifts) / 60) * 52) / 12);
  const days = officeDays(shifts);

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      {/* Same top row as the other settings lists: "?" on the left, the main button on the right. */}
      <div className="flex flex-wrap items-center gap-3">
        <InfoTip label={t.common.aboutPage}>{s.intro}</InfoTip>
        <span className="flex-1" />
        <button type="button" className="btn btn-compact" onClick={() => setSheet({ row: null })}>
          <Plus aria-hidden className="size-4" />
          {s.add}
        </button>
      </div>

      {/* The answer first: when the studio is open, worked out from the shifts below. One line a shift. */}
      <section className="flex flex-col gap-2 rounded-[14px] border border-line bg-card p-5">
        <span className="text-sm text-muted">{s.openLabel}</span>
        {shifts.length === 0 ? (
          <b className="font-display text-lg">{s.closed}</b>
        ) : (
          <ul className="flex flex-col gap-1">
            {shifts.map((x) => (
              <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                <b className="font-display text-lg tabular-nums">{span(x, s.nextDay)}</b>
                <span className="text-sm text-muted">{x.name}</span>
              </li>
            ))}
          </ul>
        )}
        <span className="text-sm text-muted tabular-nums">
          {fill(s.openLine, { days, hours: openHours })}
        </span>
        {cost.per_hour == null && cost.per_office_hour != null ? (
          <span className="text-sm text-muted tabular-nums">{fill(s.officeCost, { rs: cost.per_office_hour.toLocaleString("en-US") })}</span>
        ) : null}
      </section>

      <section className="flex flex-col gap-2.5">
        <h3 className="text-lg">{s.title}</h3>
        {shifts.length === 0 ? <p className="rounded-[14px] border border-line bg-card px-5 py-4 text-muted">{s.empty}</p> : null}
        <ul className="-mx-2 flex flex-col">
          {shifts.map((x) => {
            const night = x.start >= 12 || x.start + x.hours > 24;
            const Icon = night ? Moon : Sun;
            return (
              <li key={x.id}>
                <button type="button" onClick={() => setSheet({ row: x })}
                  className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-left transition-colors hover:bg-soft">
                  <span aria-hidden className="flex size-9 flex-none items-center justify-center rounded-lg bg-inset text-muted">
                    <Icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-semibold">{x.name}</b>
                    <span className="block truncate text-sm text-muted tabular-nums">{span(x, s.nextDay)}</span>
                  </span>
                  <span className="hidden text-sm text-muted tabular-nums sm:block">
                    {fill(s.rowLine, { hours: x.hours, brk: x.break_hours })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="text-sm text-muted">{s.peopleHint}</p>

      {sheet ? <ShiftSheet key={sheet.row?.id ?? "new"} row={sheet.row} onDone={done} onCancel={() => setSheet(null)} /> : null}
    </div>
  );
}

const order = [1, 2, 3, 4, 5, 6, 0];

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
        {error ? (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
            <TriangleAlert aria-hidden className="size-4" />
            {error}
          </p>
        ) : null}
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

function Stepper({ label, value, min, max, step = 1, suffix, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (v: number) => void;
}) {
  const [dir, setDir] = useState<"up" | "down">("up");
  const id = useId();
  const go = (by: number) => {
    setDir(by > 0 ? "up" : "down");
    onChange(Math.min(max, Math.max(min, Math.round((value + by) * 2) / 2)));
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-bold" id={id}>{label}</span>
      <div role="group" aria-labelledby={id} className="inline-flex items-center self-start rounded-[10px] border border-line bg-card">
        <button type="button" className="inline-flex size-10 items-center justify-center rounded-l-[10px] text-muted hover:text-text disabled:opacity-40"
          aria-label={`${label} −`} disabled={value <= min} onClick={() => go(-step)}>−</button>
        <output aria-live="polite" className="min-w-14 px-1 text-center font-semibold tabular-nums">
          <Roll value={`${value}${suffix ?? ""}`} dir={dir} />
        </output>
        <button type="button" className="inline-flex size-10 items-center justify-center rounded-r-[10px] text-muted hover:text-text disabled:opacity-40"
          aria-label={`${label} +`} disabled={value >= max} onClick={() => go(step)}>+</button>
      </div>
    </div>
  );
}

function ShiftSheet({ row, onDone, onCancel }: { row: Shift | null; onDone: (t: string) => void; onCancel: () => void }) {
  const { t } = useLanguage();
  const s = t.settings.shifts;
  const c = t.settings.costs;
  const [name, setName] = useState(row?.name ?? "");
  const [start, setStart] = useState(row?.start ?? 9);
  const [hours, setHours] = useState(row?.hours ?? 9);
  const [brk, setBrk] = useState(row?.break_hours ?? 1);
  const [days, setDays] = useState(row?.days ?? 63);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = name.trim() !== "" && days > 0 && brk < hours;
  const { end, nextDay } = shiftEnd(start, hours);
  const db = createClient();

  async function save(close: () => void) {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const { error: failed } = await db.rpc("save_shift_rule", {
      p: { id: row?.id ?? null, name: name.trim(), start, hours, break: brk, days },
    });
    setBusy(false);
    if (failed) return setError(failed.message?.includes("shift_in_use") ? s.errors.inUse : failed.message?.includes("invalid") ? s.errors.invalid : s.errors.unknown);
    onDone(s.saved);
    close();
  }

  async function remove(close: () => void) {
    if (!row || busy) return;
    setBusy(true);
    setError(null);
    // People on this shift come first: their hours would vanish with it.
    const { error: failed } = await db.rpc("delete_shift_rule", { p_id: row.id });
    setBusy(false);
    if (failed) return setError(failed.message?.includes("shift_in_use") ? s.errors.inUse : s.errors.unknown);
    onDone(s.removed);
    close();
  }

  return (
    <Sheet
      title={row ? s.edit : s.add}
      remove={row ? s.remove : null}
      busy={busy}
      ready={ready}
      error={error}
      onClosed={onCancel}
      onSave={(close) => void save(close)}
      onRemove={(close) => void remove(close)}
    >
      <label className="flex flex-col gap-1.5 font-bold">
        {s.name}
        <input className="field font-normal" value={name} maxLength={24} placeholder={s.nameHint} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <label className="flex flex-col gap-1.5 font-bold">
          {s.starts}
          <select className="field !min-h-10 !w-auto font-normal tabular-nums" value={start} onChange={(e) => setStart(Number(e.target.value))}>
            {Array.from({ length: 48 }, (_, i) => i / 2).map((h) => <option key={h} value={h}>{at(h)}</option>)}
          </select>
        </label>
        <Stepper label={s.hours} value={hours} min={1} max={23} step={0.5} suffix=" h" onChange={(v) => { setHours(v); if (brk >= v) setBrk(Math.max(0, v - 1)); }} />
        <Stepper label={s.brk} value={brk} min={0} max={8} step={0.5} suffix=" h" onChange={setBrk} />
      </div>
      <p className="rounded-[10px] bg-inset px-4 py-3 text-sm">
        {fill(s.ends, { time: at(end), next: nextDay || end === 24 ? ` (${s.nextDay})` : "", work: Math.max(hours - brk, 0) })}
      </p>
      <div className="flex flex-col gap-1.5">
        <span className="font-bold">{s.days}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={s.days}>
          {order.map((d) => {
            const on = (days & (1 << d)) !== 0;
            return (
              <button key={d} type="button" aria-pressed={on} aria-label={t.settings.dayNames[(d + 6) % 7]} onClick={() => setDays(days ^ (1 << d))}
                className={`min-h-9 min-w-12 rounded-full border px-3 text-sm font-semibold transition-colors ${on ? "border-chip-line bg-chip text-chip-text" : "border-line text-muted"}`}>
                {t.settings.dayNames[(d + 6) % 7]}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-sm text-muted">{s.hint}</p>
    </Sheet>
  );
}
