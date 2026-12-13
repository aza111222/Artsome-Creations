"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { closeDialog, onDialogCancel, openDialog } from "@/lib/motion";
import type { TargetPlan } from "@/lib/order-price";

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;

/**
 * "Set all to target": a preview first. One line per service that changes (price and profit, old to new),
 * one quiet line for the rest, two switches. Apply only fills the list boxes; Save in the list bar keeps them.
 */
export function SetTargetDialog({
  plan,
  names,
  target,
  lowest,
  onChange,
  onApply,
  onClose,
}: {
  plan: TargetPlan;
  /** Service name by key. */
  names: Record<string, string>;
  target: number;
  lowest: number;
  /** The switches changed: the parent works out a new plan. */
  onChange: (opts: { onlyRaise: boolean; setMinimum: boolean }) => void;
  onApply: () => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const s = t.rates.setTarget;
  const ref = useRef<HTMLDialogElement>(null);
  const [onlyRaise, setOnlyRaise] = useState(true);
  const [setMin, setSetMin] = useState(false);

  useEffect(() => {
    openDialog(ref.current);
  }, []);

  const n = plan.changes.length;
  const allUp = plan.changes.every((c) => c.to >= c.from);
  const stuck = plan.blocked.length;
  const lead = n > 0 ? (allUp ? s.leadUp : s.lead) : stuck > 0 ? s.stuckOnly : s.none;
  const fill = (text: string) => text.replaceAll("{n}", String(n)).replaceAll("{pct}", String(target));

  const toggle = (label: string, on: boolean, flip: () => void) => (
    <div className="flex items-center justify-between gap-4">
      <span className="text-sm">{label}</span>
      <button type="button" role="switch" className="switch" aria-checked={on} aria-label={label} onClick={flip}>
        <span />
      </button>
    </div>
  );

  return (
    <dialog
      tabIndex={-1}
      ref={ref}
      className="confirm !w-[min(520px,calc(100vw-32px))] !gap-0 !p-0"
      aria-labelledby="target-title"
      onCancel={onDialogCancel}
      onClose={onClose}
    >
      <div className="px-6 pt-5 pb-2">
        <h3 id="target-title" className="text-lg font-semibold">
          {s.title.replace("{pct}", String(target))}
        </h3>
        <p className="mt-1 text-sm text-muted">{fill(lead)}</p>
      </div>

      <div className="px-6 pb-2">
        {plan.changes.length > 0 ? (
          <ul>
            {plan.changes.map((c) => (
              <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 py-2.5 tabular-nums sm:grid-cols-[minmax(0,1fr)_11rem_6rem]">
                <span className="col-span-2 truncate font-semibold sm:col-span-1">{names[c.key] ?? c.key}</span>
                <span className="text-left whitespace-nowrap sm:text-right">
                  <span className="text-muted">{rs(c.from)}</span>
                  <span className="mx-1.5 text-muted">→</span>
                  <b>{rs(c.to)}</b>
                </span>
                <span className="text-right whitespace-nowrap">
                  <span className="text-muted">{c.profitFrom}%</span>
                  <span className="mx-1.5 text-muted">→</span>
                  <b className="text-ok">{c.profitTo}%</b>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {plan.same.length > 0 && n > 0 ? (
          <p className="mt-1 mb-3 text-sm text-muted">{fill(s.keep).replaceAll("{n}", String(plan.same.length))}</p>
        ) : null}
        {stuck > 0 ? (
          <ul className="mt-1 mb-3 flex flex-col gap-1.5 rounded-[10px] border border-warn-line bg-warn-soft p-3 text-sm text-warn-text">
            {plan.blocked.map((b) => (
              <li key={b.key}>
                {s.stuck
                  .replaceAll("{name}", names[b.key] ?? b.key)
                  .replaceAll("{fee}", rs(b.fee))
                  .replaceAll("{want}", rs(b.want))}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-col pt-1">
          {toggle(s.onlyRaise, onlyRaise, () => {
            setOnlyRaise(!onlyRaise);
            onChange({ onlyRaise: !onlyRaise, setMinimum: setMin });
          })}
          {toggle(s.setMin.replace("{pct}", String(lowest)), setMin, () => {
            setSetMin(!setMin);
            onChange({ onlyRaise, setMinimum: !setMin });
          })}
        </div>
        <p className="mt-2 text-xs text-muted">{s.note}</p>
      </div>

      <div className="flex items-center justify-end gap-2.5 px-6 pt-3 pb-5">
        <button type="button" className="btn-ghost btn-compact" autoFocus onClick={() => closeDialog(ref.current)}>
          {s.cancel}
        </button>
        <button type="button" className="btn btn-compact" disabled={n === 0} onClick={onApply}>
          {s.apply.replace("{n}", String(n))}
        </button>
      </div>
    </dialog>
  );
}
