"use client";

import Link from "next/link";
import { Pencil, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { closeDialog, onDialogCancel, openDialog, shake, SlotText } from "@/lib/motion";
import { parseMoney } from "@/lib/rates";
import type { Costs } from "@/lib/service-form";
import { createClient } from "@/lib/supabase/client";

const comma = (x: string) => (/^\d+$/.test(x) ? Number(x).toLocaleString("en-US") : x);

/** The studio's pricing numbers: three big ones, then the adjustments as small chips. One Edit opens the side sheet. */
export function PricingSettings({
  costs,
  onSaved,
  intro = false,
  staleUsd = 0,
  busy: filling = false,
  onFillUsd,
  onSetTarget,
}: {
  costs: Costs;
  onSaved: () => void;
  intro?: boolean;
  /** How many USD prices no longer match PKR + abroad %. */
  staleUsd?: number;
  busy?: boolean;
  onFillUsd?: () => void;
  onSetTarget?: () => void;
}) {
  const { t } = useLanguage();
  const c = t.rates.cost;
  const p = t.rates.pricing;
  const [editing, setEditing] = useState(false);

  // Counts up from 0 when the page opens.
  const count = (n: number) => (intro ? <SlotText from="0" to={String(n)} format={comma} /> : n.toLocaleString("en-US"));
  const notSet = <span className="font-normal text-muted">{c.notSet}</span>;

  return (
    <section className="rounded-[16px] border border-line bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold">{p.title}</h3>
        <button type="button" className="btn-ghost btn-compact min-h-9 gap-1.5 !text-accent" onClick={() => setEditing(true)}>
          <Pencil aria-hidden className="size-3.5" />
          {c.edit}
        </button>
      </div>

      <div className="mt-4 grid gap-5 sm:grid-cols-3 sm:gap-0">
        <div className="sm:pr-6">
          <p className="text-sm text-muted">{c.studioHour}</p>
          <p className="mt-0.5 text-[26px] leading-tight font-semibold tabular-nums">
            {costs.perHour == null ? notSet : <>Rs {count(costs.perHour)}</>}
          </p>
          <Link href="/settings/costs" className="mt-1 inline-block text-xs font-semibold text-accent underline underline-offset-2">
            {costs.perHour == null ? c.needArtist : c.fromKharcha}
          </Link>
        </div>
        <div className="sm:border-l sm:border-line sm:px-6">
          <p className="text-sm text-muted">{p.exchange}</p>
          <p className="mt-0.5 text-[26px] leading-tight font-semibold whitespace-nowrap tabular-nums">
            {costs.usdRate == null ? notSet : <>1 USD = Rs {count(costs.usdRate)}</>}
          </p>
          {onFillUsd ? (
            <button
              type="button"
              disabled={filling}
              title={c.updateUsdTip}
              className={`mt-1.5 h-8 rounded-full border px-3 text-[13px] font-semibold ${staleUsd > 0 ? "border-warn-line bg-warn-soft text-warn-text" : "border-line text-accent"}`}
              onClick={onFillUsd}
            >
              {c.updateUsd}
              {staleUsd > 0 ? ` · ${staleUsd}` : ""}
            </button>
          ) : null}
        </div>
        <div className="sm:border-l sm:border-line sm:pl-6">
          <p className="text-sm text-muted">{c.target}</p>
          <p className="mt-0.5 text-[26px] leading-tight font-semibold tabular-nums">
            {costs.targetProfit == null ? notSet : <>{count(costs.targetProfit)}%</>}
          </p>
          {onSetTarget ? (
            <button
              type="button"
              title={t.rates.setTarget.buttonTip}
              className="mt-1.5 h-8 rounded-full border border-line px-3 text-[13px] font-semibold text-accent"
              onClick={onSetTarget}
            >
              {t.rates.setTarget.button}
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm">
        <span className="mr-1 text-muted">{p.adjust}</span>
        <Chip label={p.lowest} value={costs.lowestProfit == null ? null : `${costs.lowestProfit}%`} none={c.notSet} />
        <Chip label={p.abroad} value={costs.markup == null ? null : `+${costs.markup}%`} none={c.notSet} />
        <Chip label={p.revisions} value={costs.revisionPct == null ? null : `+${costs.revisionPct}%`} none={c.notSet} />
        <Chip label={t.rates.panel.levels.medium} value={costs.difficultyMedium == null ? null : `×${costs.difficultyMedium}`} none={c.notSet} />
        <Chip label={t.rates.panel.levels.hard} value={costs.difficultyHard == null ? null : `×${costs.difficultyHard}`} none={c.notSet} />
      </div>

      {editing ? (
        <PricingSheet
          costs={costs}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onSaved();
          }}
        />
      ) : null}
    </section>
  );
}

function Chip({ label, value, none }: { label: string; value: string | null; none: string }) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-line/50 px-3 whitespace-nowrap text-muted">
      {label}
      <b className={`tabular-nums ${value == null ? "font-normal" : "text-text"}`}>{value ?? none}</b>
    </span>
  );
}

type Key = "rate" | "abroad" | "target" | "lowest" | "revisions" | "medium" | "hard";

/** Side sheet: every pricing number in two tidy groups. Saves one by one and says which one failed. */
function PricingSheet({ costs, onClose, onSaved }: { costs: Costs; onClose: () => void; onSaved: () => void }) {
  const { t } = useLanguage();
  const p = t.rates.pricing;
  const ref = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const text = (n: number | null | undefined) => (n == null ? "" : String(n));
  const [v, setV] = useState<Record<Key, string>>({
    rate: text(costs.usdRate),
    abroad: text(costs.markup),
    target: text(costs.targetProfit),
    lowest: text(costs.lowestProfit),
    revisions: text(costs.revisionPct),
    medium: text(costs.difficultyMedium),
    hard: text(costs.difficultyHard),
  });
  const [errors, setErrors] = useState<Partial<Record<Key, true>>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    openDialog(ref.current);
  }, []);

  const set = (key: Key, value: string) => {
    setV((all) => ({ ...all, [key]: value }));
    setErrors((all) => ({ ...all, [key]: undefined }));
    setFailed(null);
  };

  async function save() {
    if (busy) return;
    const read = (s: string) => (s.trim() === "" ? null : parseMoney(s));
    const rate = read(v.rate);
    const abroad = read(v.abroad);
    const target = read(v.target);
    const lowest = read(v.lowest);
    const revisions = read(v.revisions);
    const medium = read(v.medium);
    const hard = read(v.hard);
    // parseMoney already allows at most 2 decimals, so no extra rounding test is needed here.
    const bad: Partial<Record<Key, true>> = {};
    if (v.rate.trim() && (rate === null || rate <= 0)) bad.rate = true;
    if (v.abroad.trim() && (abroad === null || abroad <= 0 || abroad > 500)) bad.abroad = true;
    if (target === null || target < 1 || target > 80) bad.target = true;
    if (lowest === null || lowest < 0 || (target !== null && lowest > target)) bad.lowest = true;
    if (revisions === null || revisions > 100) bad.revisions = true;
    if (medium === null || medium <= 1 || medium > 5) bad.medium = true;
    if (hard === null || medium === null || hard <= medium || hard > 5) bad.hard = true;
    setErrors(bad);
    setFailed(null);
    if (Object.keys(bad).length > 0) return shake(form.current);

    setBusy(true);
    const db = createClient();
    // One after another (not together), so a failure names the exact number that did not save.
    const steps: { label: string; run: () => PromiseLike<{ error: unknown }> }[] = [
      { label: p.usdRate, run: () => db.rpc("save_studio_costs", { p_cost: costs.manualPerHour ?? null, p_rate: rate }) },
      { label: p.abroad, run: () => db.rpc("save_abroad_markup", { p_pct: abroad }) },
      { label: `${p.target}, ${p.lowest}, ${p.revisions}`, run: () => db.rpc("save_profit_settings", { p: { target, lowest, revision: revisions } }) },
      { label: `${p.medium}, ${p.hard}`, run: () => db.rpc("save_difficulty_settings", { p: { medium, hard } }) },
    ];
    const failedLabels: string[] = [];
    for (const step of steps) {
      try {
        const { error } = await step.run();
        if (error) failedLabels.push(step.label);
      } catch {
        failedLabels.push(step.label);
      }
    }
    setBusy(false);
    if (failedLabels.length === 0) return onSaved();
    setFailed(p.errors.failed.replace("{what}", failedLabels.join("; ")));
    shake(form.current);
  }

  const field = (
    key: Key,
    label: string,
    hint: string,
    error: string,
    opts: { prefix?: string; suffix?: string; wide?: boolean } = {},
  ) => (
    <div className={opts.wide ? "col-span-2" : ""}>
      <label htmlFor={`pricing-${key}`} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <span className="relative block">
        {opts.prefix ? (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
            {opts.prefix}
          </span>
        ) : null}
        <input
          id={`pricing-${key}`}
          inputMode="decimal"
          autoComplete="off"
          className={`field !bg-card tabular-nums ${opts.prefix ? (opts.prefix.length > 1 ? "!pl-9" : "!pl-7") : ""} ${opts.suffix ? "!pr-12" : ""}`}
          value={v[key]}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={`pricing-${key}-hint`}
          onChange={(e) => set(key, e.target.value)}
        />
        {opts.suffix ? (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">
            {opts.suffix}
          </span>
        ) : null}
      </span>
      <span id={`pricing-${key}-hint`} className={`mt-1 block min-h-[18px] text-xs ${errors[key] ? "font-semibold text-accent" : "text-muted"}`}>
        {errors[key] ? error : hint}
      </span>
    </div>
  );

  return (
    <dialog
      tabIndex={-1}
      ref={ref}
      className="sheet"
      aria-labelledby="pricing-title"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && closeDialog(ref.current)}
    >
      <form
        ref={form}
        noValidate
        className="flex min-h-full flex-col gap-6 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="pricing-title" className="text-xl">
              {p.title}
            </h2>
            <p className="mt-1 text-sm text-muted">{p.intro}</p>
          </div>
          <button type="button" className="btn-icon min-h-11 flex-none text-muted" aria-label={p.close} onClick={() => closeDialog(ref.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-xs font-bold tracking-wider text-muted uppercase">{p.base}</legend>
          <div className="grid grid-cols-2 gap-x-3.5 gap-y-4">
            <div>
              <label htmlFor="pricing-hour" className="mb-1.5 block text-sm font-semibold">
                {p.studioHour}
              </label>
              <span className="relative block">
                <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">Rs</span>
                <input id="pricing-hour" readOnly tabIndex={-1} className="field !bg-inset !pl-9 text-muted tabular-nums" value={costs.perHour == null ? "" : costs.perHour.toLocaleString("en-US")} />
              </span>
              <span className="mt-1 block min-h-[18px] text-xs text-muted">
                {p.studioHourHint} ·{" "}
                <Link href="/settings/costs" className="font-semibold text-accent underline underline-offset-2">
                  {p.viewCosts}
                </Link>
              </span>
            </div>
            {field("rate", p.usdRate, p.usdRateHint, p.errors.rate, { prefix: "Rs", suffix: "/ $1" })}
            {field("target", p.target, p.targetHint, p.errors.target, { suffix: "%" })}
            {field("lowest", p.lowest, p.lowestHint, p.errors.lowest, { suffix: "%" })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-xs font-bold tracking-wider text-muted uppercase">{p.adjust}</legend>
          <div className="grid grid-cols-2 gap-x-3.5 gap-y-4">
            {field("abroad", p.abroad, p.abroadHint, p.errors.abroad, { prefix: "+", suffix: "%" })}
            {field("revisions", p.revisions, p.revisionsHint, p.errors.revisions, { prefix: "+", suffix: "%" })}
            {field("medium", p.medium, p.mediumHint, p.errors.medium, { prefix: "×" })}
            {field("hard", p.hard, p.hardHint, p.errors.hard, { prefix: "×" })}
          </div>
        </fieldset>

        <div role="status" className="empty:hidden">
          {failed ? <p className="rounded-[10px] bg-soft p-3 text-sm font-semibold">{failed}</p> : null}
        </div>

        <div className="mt-auto flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <button type="button" className="btn-ghost btn-compact" onClick={() => closeDialog(ref.current)}>
            {p.cancel}
          </button>
          <button type="submit" className="btn btn-compact" disabled={busy} aria-busy={busy}>
            {p.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
