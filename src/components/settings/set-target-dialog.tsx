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
  onChange: (opts: { onlyRaise: boolean; setMinimum: boolean; setPrice: boolean }) => void;
  onApply: () => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const s = t.rates.setTarget;
  const ref = useRef<HTMLDialogElement>(null);
  const [onlyRaise, setOnlyRaise] = useState(true);
  const [setMin, setSetMin] = useState(false);
  const [setPrice, setSetPrice] = useState(true);

  useEffect(() => {
    openDialog(ref.current);
  }, []);

  const n = plan.changes.length;
  const allUp = plan.changes.every((c) => c.to >= c.from);
  const lead = !setPrice && !setMin ? s.pickOne : n === 0 ? (setPrice ? s.none : s.noneMin) : setPrice ? (allUp ? s.leadUp : s.lead) : s.leadMin;
  const title = setPrice && setMin ? s.titleBoth : setMin ? s.titleMin : s.title;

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
          {title.replace("{pct}", String(target)).replace("{low}", String(lowest))}
        </h3>
        <p className="mt-1 text-sm text-muted">{lead.replaceAll("{n}", String(n)).replaceAll("{pct}", String(target)).replaceAll("{low}", String(lowest))}</p>
      </div>

      <div className="px-6 pb-2">
        {plan.changes.length > 0 ? (
          <ul>
            {plan.changes.map((c) => {
              // A price line when the price moves; otherwise the minimum takes its place.
              const main = c.to !== c.from ? { from: c.from, to: c.to, pf: c.profitFrom, pt: c.profitTo } : c.min ? { from: c.min.from, to: c.min.to, pf: c.min.profitFrom, pt: c.min.profitTo } : null;
              const minOnly = c.to === c.from;
              return (
                <li key={c.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 py-2.5 tabular-nums sm:grid-cols-[minmax(0,1fr)_11rem_6rem]">
                  <span className="col-span-2 min-w-0 sm:col-span-1">
                    <span className="block truncate font-semibold">{names[c.key] ?? c.key}</span>
                  </span>
                  {main ? (
                    <>
                      <span className="text-left whitespace-nowrap sm:text-right">
                        <span className="text-muted">{rs(main.from)}</span>
                        <span className="mx-1.5 text-muted">→</span>
                        <b>{rs(main.to)}</b>
                      </span>
                      <span className="text-right whitespace-nowrap">
                        <span className="text-muted">{main.pf}%</span>
                        <span className="mx-1.5 text-muted">→</span>
                        <b className="text-ok">{main.pt}%</b>
                      </span>
                    </>
                  ) : null}
                  {!minOnly && c.min ? (
                    <span className="col-span-full text-xs text-muted">
                      {s.minMove.replace("{from}", rs(c.min.from)).replace("{to}", rs(c.min.to)).replace("{pct}", String(c.min.profitTo))}
                    </span>
                  ) : null}
                  {c.fee ? (
                    <span className="col-span-full text-xs text-muted">
                      {s.feeMove.replace("{from}", rs(c.fee.from.price)).replace("{to}", rs(c.fee.to.price))}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {setPrice && plan.same.length > 0 && n > 0 ? (
          <p className="mt-1 mb-3 text-sm text-muted">{s.keep.replaceAll("{n}", String(plan.same.length)).replaceAll("{pct}", String(target))}</p>
        ) : null}
        <div className="flex flex-col pt-1">
          {toggle(s.setPrice.replace("{pct}", String(target)), setPrice, () => {
            setSetPrice(!setPrice);
            onChange({ onlyRaise, setMinimum: setMin, setPrice: !setPrice });
          })}
          {toggle(s.setMin.replace("{pct}", String(lowest)), setMin, () => {
            setSetMin(!setMin);
            onChange({ onlyRaise, setMinimum: !setMin, setPrice });
          })}
          {setPrice
            ? toggle(s.onlyRaise, onlyRaise, () => {
                setOnlyRaise(!onlyRaise);
                onChange({ onlyRaise: !onlyRaise, setMinimum: setMin, setPrice });
              })
            : null}
        </div>
        <p className="mt-2 text-xs text-muted">{plan.changes.some((c) => c.fee) ? `${s.feeNote} ` : ""}{s.note}</p>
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
