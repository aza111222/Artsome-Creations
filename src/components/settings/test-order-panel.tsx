"use client";

import { closeDialog, onDialogCancel, openDialog, SlideGroup } from "@/lib/motion";
import { Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import type { Currency } from "@/lib/order";
import type { RateRow } from "@/lib/rates";
import { ARTIST_DAY_HOURS } from "@/lib/profit";
import { orderMath, type Costs } from "@/lib/service-form";

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Hours money for one currency of a service. */
const money = (row: RateRow, cur: Currency) =>
  cur === "PKR"
    ? {
        price: row.pkr?.low ?? null,
        min: row.pkr?.min ?? null,
        order: row.pkrOrder?.price ?? null,
        orderMin: row.pkrOrder?.min ?? null,
      }
    : { price: row.low, min: row.min, order: row.order?.price ?? null, orderMin: row.order?.min ?? null };

/**
 * What an order of one service takes and earns. Nothing is saved: the Owner only tries numbers.
 */
export function TestOrderPanel({
  rows,
  costs,
  onClose,
}: {
  rows: RateRow[];
  costs: Costs;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const p = t.rates.test;
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(rows[0]?.key ?? "");
  const [qty, setQty] = useState("10");
  // How many artists work on the order together: the days follow from it.
  const [artists, setArtists] = useState(1);
  // Add-ons picked for this test, by name, with how many.
  const [picked, setPicked] = useState<Record<string, string>>({});

  useEffect(() => {
    openDialog(ref.current);
  }, []);

  const row = rows.find((r) => r.key === key) ?? rows[0];
  const addons = useMemo(() => row?.addons ?? [], [row]);
  const count = Math.max(Number(qty.trim()) || 0, 0);

  const math = (cur: Currency) => {
    if (!row) return null;
    const m = money(row, cur);
    return orderMath(
      {
        unitHours: row.hours ?? 0,
        orderHours: row.orderHours ?? 0,
        bufferPct: row.bufferPct ?? 10,
        unitPrice: m.price,
        unitMin: m.min,
        orderPrice: m.order,
        orderMin: m.orderMin,
        perHour: costs.perHour,
        teamHoursPerDay: ARTIST_DAY_HOURS * artists,
      },
      count,
      addons
        .filter((a) => picked[a.name] !== undefined)
        .map((a) => {
          const am = cur === "PKR" ? a.pkr : a.usd;
          return { hours: a.hours, animPct: a.animPct, price: am?.price ?? 0, min: am?.min ?? 0, qty: Math.max(Number(picked[a.name]) || 0, 0) };
        }),
    );
  };

  const pk = math("PKR");
  const us = math("USD");
  // The PKR list leads when the service has one; otherwise the dollar list.
  const leadCur: Currency = row?.pkr ? "PKR" : "USD";
  const lead = leadCur === "PKR" ? pk : us;
  const other = leadCur === "PKR" ? us : pk;
  const money$ = (n: number | null | undefined) => (leadCur === "PKR" ? rs(n ?? 0) : usd(n ?? 0));
  const qtyLabel = row?.unit === "second" ? p.qtySecond : row?.unit === "minute" ? p.qtyMinute : p.qtyEach;

  return (
    <dialog
      tabIndex={-1}
      ref={ref}
      className="sheet"
      aria-labelledby="test-order-title"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && closeDialog(ref.current)}
    >
      <div className="flex min-h-full flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="test-order-title" className="text-xl">{p.title}</h2>
            <p className="text-sm text-muted">{p.hint}</p>
          </div>
          <button type="button" className="btn-icon min-h-11 text-muted" aria-label={p.close} onClick={() => closeDialog(ref.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{p.service}</span>
          <select
            className="field !bg-card"
            value={row?.key ?? ""}
            onChange={(e) => {
              setKey(e.target.value);
              // A different service has different add-ons.
              setPicked({});
            }}
          >
            {rows.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label ?? r.key}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{qtyLabel}</span>
          <input
            className="field !bg-card tabular-nums"
            inputMode="numeric"
            aria-label={qtyLabel}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{p.artists}</span>
          <SlideGroup kind="pill" active={String(artists)} role="group" aria-label={p.artists} className="inline-flex self-start rounded-[10px] bg-line/50 p-[3px]">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={artists === n}
                onClick={() => setArtists(n)}
                className={`inline-flex min-h-9 min-w-11 items-center justify-center rounded-lg px-3 text-sm ${artists === n ? "bg-card font-semibold shadow-sm" : "text-muted"}`}
              >
                {n}
              </button>
            ))}
          </SlideGroup>
        </div>

        {addons.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{p.addons}</span>
            {addons
              .filter((a) => picked[a.name] !== undefined)
              .map((a) => (
                <div key={a.name} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                  <input
                    className="field w-16 !bg-card text-center tabular-nums"
                    inputMode="numeric"
                    aria-label={`${a.name} ×`}
                    value={picked[a.name]}
                    onChange={(e) => setPicked((all) => ({ ...all, [a.name]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="btn-icon min-h-11 text-muted"
                    aria-label={`${p.removeAddon} ${a.name}`}
                    onClick={() =>
                      setPicked((all) => {
                        const next = { ...all };
                        delete next[a.name];
                        return next;
                      })
                    }
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </div>
              ))}
            <div className="flex flex-wrap gap-2">
              {addons
                .filter((a) => picked[a.name] === undefined)
                .map((a) => (
                  <button
                    key={a.name}
                    type="button"
                    className="btn-ghost btn-compact"
                    onClick={() => setPicked((all) => ({ ...all, [a.name]: "1" }))}
                  >
                    <Plus aria-hidden className="size-4" />
                    {a.name}
                  </button>
                ))}
            </div>
          </div>
        ) : null}

        {lead ? (
          <>
            <div className="flex flex-col gap-1 rounded-[10px] bg-inset px-3 py-2.5 text-[13.5px] tabular-nums">
              <span className="flex justify-between gap-3">
                <span>{p.brUnit}</span>
                <b>{lead.unitHours} h</b>
              </span>
              {lead.orderHours > 0 ? (
                <span className="flex justify-between gap-3 text-muted">
                  <span>{p.brOrder}</span>
                  <b className="font-normal">{lead.orderHours} h</b>
                </span>
              ) : null}
              {lead.addonHours > 0 ? (
                <span className="flex justify-between gap-3 text-muted">
                  <span>{p.brAddons}</span>
                  <b className="font-normal">{lead.addonHours} h</b>
                </span>
              ) : null}
              <span className="flex justify-between gap-3 text-muted">
                <span>{p.brBuffer.replace("{pct}", String(row?.bufferPct ?? 10))}</span>
                <b className="font-normal">{lead.bufferHours} h</b>
              </span>
              <span className="flex justify-between gap-3 border-t border-line pt-1 font-semibold">
                <span>{p.brTotal}</span>
                <span>
                  {lead.totalHours} h{lead.days ? ` · ${p.brDays.replace("{days}", String(lead.days))}` : ""}
                </span>
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-muted">{p.clientPrice}</span>
                <b className="font-display text-2xl tabular-nums">{money$(lead.clientPrice)}</b>
              </span>
              <span className="flex justify-between gap-3 text-sm text-muted tabular-nums">
                <span>{p.minimum}</span>
                <span>{money$(lead.clientMin)}</span>
              </span>
              <span className="flex justify-between gap-3 text-sm text-muted tabular-nums">
                <span>{p.studioCost}</span>
                <span>{lead.cost == null ? "—" : rs(lead.cost)}</span>
              </span>
              {lead.profitPrice != null ? (
                <span className={`flex justify-between gap-3 text-sm font-semibold tabular-nums ${lead.profitPrice < 0 ? "text-accent" : "text-ok"}`}>
                  <span>{p.atPrice}</span>
                  <span>
                    {lead.profitPrice < 0 ? p.lossWord.replace("{loss}", rs(-lead.profitPrice)) : `${p.profitWord} ${rs(lead.profitPrice)} (${lead.profitPricePct}%)`}
                  </span>
                </span>
              ) : null}
              {lead.profitMin != null ? (
                <span className={`flex justify-between gap-3 text-sm font-semibold tabular-nums ${lead.profitMin < 0 ? "text-accent" : "text-ok"}`}>
                  <span>{p.atMinimum}</span>
                  <span>
                    {lead.profitMin < 0 ? p.lossWord.replace("{loss}", rs(-lead.profitMin)) : `${p.profitWord} ${rs(lead.profitMin)} (${lead.profitMinPct}%)`}
                  </span>
                </span>
              ) : null}
              {other ? (
                <span className="flex justify-between gap-3 text-sm text-muted tabular-nums">
                  <span>{leadCur === "PKR" ? "USD" : "PKR"}</span>
                  <span>{leadCur === "PKR" ? `${usd(other.clientPrice)}, ${p.minimum.toLowerCase()} ${usd(other.clientMin)}` : `${rs(other.clientPrice)}, ${p.minimum.toLowerCase()} ${rs(other.clientMin)}`}</span>
                </span>
              ) : (
                <span className="text-sm text-muted">{p.noOtherList}</span>
              )}
            </div>
          </>
        ) : (
          <p className="text-muted">{p.noPrice}</p>
        )}

        <div className="mt-auto flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <button type="button" className="btn btn-compact" onClick={() => closeDialog(ref.current)}>
            {p.close}
          </button>
        </div>
      </div>
    </dialog>
  );
}
