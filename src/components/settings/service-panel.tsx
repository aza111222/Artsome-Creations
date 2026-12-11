"use client";

import { openDialog, closeDialog, onDialogCancel, shake, SlideGroup } from "@/lib/motion";
import { Plus, TriangleAlert, X, ChevronDown } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { parseMoney } from "@/lib/rates";
import type { WorkStepPer } from "@/lib/rates";
import {
  checkForm,
  profit,
  serviceError,
  stepPrice,
  stepsBelowMin,
  toPayload,
  toUsd,
  type Costs,
  type ServiceForm,
  type Unit,
} from "@/lib/service-form";
import { createClient } from "@/lib/supabase/client";

const rs = (n: number) => `Rs ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const usd = (n: number) => `$${n.toLocaleString("en-US", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Add / Edit service, as a side panel from the right (full screen on a phone).
 * A native modal dialog keeps focus inside and closes on Escape.
 */
export function ServicePanel({
  form: start,
  costs,
  onClose,
  onSaved,
  onDelete,
}: {
  form: ServiceForm;
  costs: Costs;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
}) {
  const { t } = useLanguage();
  const p = t.rates.panel;
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(start);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<keyof typeof p.errors | null>(null);
  // USD the Owner typed himself in this sheet stays; otherwise USD always follows PKR (+ abroad %).
  const [ownUsd, setOwnUsd] = useState({ price: false, min: false });
  // Package discount, file types and visibility stay folded away until needed (or a package step is wrong).
  const [more, setMore] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    openDialog(dialog);
  }, []);

  const set = (patch: Partial<ServiceForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFailed(null);
  };
  const errors = checkForm(form);
  const usdWant = { price: toUsd(parseMoney(form.pkr.price), costs), min: toUsd(parseMoney(form.pkr.min), costs) };
  const usdOff =
    (usdWant.price != null && parseMoney(form.usd.price) !== usdWant.price) || (usdWant.min != null && parseMoney(form.usd.min) !== usdWant.min)
      ? usdWant
      : null;
  const shown = tried ? errors : {};
  const below = new Set(stepsBelowMin(form));
  const showMore = more || below.size > 0 || Boolean(errors.step);
  const gain = profit(form, costs);
  const unitWord = p.units[form.unit].replace("per ", "");
  const pluralWord = p.unitPlural[form.unit];
  // Per minute is kept only for a service that already sells that way; new services pick second or piece.
  const unitOptions: Unit[] = form.unit === "minute" ? ["second", "each", "minute"] : ["second", "each"];
  const [newFile, setNewFile] = useState("");
  function addFile() {
    const text = newFile.trim();
    if (text && form.outputs.length < 20 && !form.outputs.some((o) => o.toLowerCase() === text.toLowerCase())) set({ outputs: [...form.outputs, text] });
    setNewFile("");
  }

  async function save() {
    setTried(true);
    if (Object.keys(errors).length > 0) {
      // Show the first problem: it may be far up the panel.
      requestAnimationFrame(() => {
        const first = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        shake(first ?? null);
        first?.focus({ preventScroll: true });
      });
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await createClient().rpc("save_service", { p: toPayload(form) });
      if (error) setFailed(serviceError(error));
      else onSaved();
    } catch {
      setFailed("unknown");
    }
    setBusy(false);
  }

  const box = (cur: "usd" | "pkr", field: "price" | "min", label: string, invalid: boolean) => (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="sr-only">{`${cur.toUpperCase()} ${label}`}</span>
      <span className="relative">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">{cur === "pkr" ? "Rs" : "$"}</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          className={`field w-full !pl-9 tabular-nums ${cur === "usd" && usdWant[field] != null && form.usd[field].trim() !== "" && parseMoney(form.usd[field]) !== usdWant[field] ? "own-usd" : "!bg-card"}`}
          title={cur === "usd" && usdWant[field] != null && form.usd[field].trim() !== "" && parseMoney(form.usd[field]) !== usdWant[field] ? t.rates.ownUsd : undefined}
          value={form[cur][field]}
          aria-invalid={invalid}
          onChange={(e) => {
            const value = e.target.value;
            if (cur === "usd") {
              setOwnUsd((o) => ({ ...o, [field]: true }));
              return set({ usd: { ...form.usd, [field]: value } });
            }
            // Typing PKR fills USD (+ abroad %), unless the Owner typed USD himself in this sheet.
            const follow = !ownUsd[field];
            const after = toUsd(parseMoney(value), costs);
            set({ pkr: { ...form.pkr, [field]: value }, ...(follow && after != null ? { usd: { ...form.usd, [field]: String(after) } } : {}) });
          }}
        />
      </span>
    </label>
  );

  const fieldError = (key: keyof typeof p.errors) => (shown[key as keyof typeof shown] ? <p className="text-sm font-bold text-accent">{p.errors[key]}</p> : null);

  return (
    <dialog tabIndex={-1}
      ref={ref}
      className="sheet"
      aria-labelledby="service-panel-title"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && closeDialog(ref.current)}
    >
      <form
        className="flex min-h-full flex-col gap-5 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="service-panel-title" className="text-xl">{form.key ? p.editTitle : p.addTitle}</h2>
          <button type="button" className="btn-icon min-h-11 text-muted" aria-label={p.close} onClick={() => closeDialog(ref.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{p.name}</span>
          <input className="field !bg-card" value={form.name} maxLength={60} aria-invalid={Boolean(shown.name)} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{p.nameUr}</span>
          <input className="field !bg-card" value={form.nameUr} maxLength={60} placeholder={form.name} onChange={(e) => set({ nameUr: e.target.value })} />
          <span className="text-xs text-muted">{p.nameUrHint}</span>
        </label>
        {fieldError("name")}
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{p.hint}</span>
          <input className="field !bg-card" value={form.hint} maxLength={120} placeholder={p.hintPh} onChange={(e) => set({ hint: e.target.value })} />
        </label>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold">{p.sold}</legend>
          <SlideGroup kind="pill" active={form.unit} className="inline-flex self-start rounded-[10px] bg-line/50 p-[3px]">
            {unitOptions.map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={form.unit === u}
                onClick={() => set({ unit: u })}
                className={`inline-flex min-h-9 items-center rounded-lg px-3 text-sm whitespace-nowrap ${form.unit === u ? "bg-card font-semibold shadow-sm" : "text-muted"}`}
              >
                {p.units[u]}
              </button>
            ))}
          </SlideGroup>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">{p.workSteps}</legend>
          <span className="-mt-1 text-xs text-muted">{p.workStepsHint}</span>
          {form.workSteps.length > 0 ? (
            <>
              {/* Header and rows share one grid, so every title sits exactly over its input. */}
              <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_2.25rem] items-center gap-x-2 gap-y-2 md:grid-cols-[minmax(0,1fr)_3.75rem_9rem_2.25rem]">
                <span className="col-span-3 text-xs text-muted md:col-span-1">{p.workStepName}</span>
                <span className="text-xs text-muted">{p.workStepHours}</span>
                <span className="col-span-2 text-xs text-muted md:col-span-1">{p.workStepPer}</span>
                <span className="hidden md:block" />
                {form.workSteps.map((ws, i) => {
                  const editWs = (patch: Partial<typeof ws>) =>
                    set({ workSteps: form.workSteps.map((row, j) => (j === i ? { ...row, ...patch } : row)) });
                  const perOptions: WorkStepPer[] = ["unit", "order"];
                  return (
                    <Fragment key={i}>
                      <input
                        className="field col-span-3 min-w-0 !bg-card md:col-span-1"
                        maxLength={60}
                        placeholder={p.workStepPh}
                        aria-label={`${p.workStepName} ${i + 1}`}
                        value={ws.name}
                        aria-invalid={Boolean(shown.workStep) && !ws.name.trim()}
                        onChange={(e) => editWs({ name: e.target.value })}
                      />
                      <input
                        className="field w-full !bg-card tabular-nums"
                        inputMode="decimal"
                        placeholder="0"
                        aria-label={`${p.workStepHours} ${i + 1}`}
                        value={ws.hours}
                        aria-invalid={Boolean(shown.workStep)}
                        onChange={(e) => editWs({ hours: e.target.value })}
                      />
                      <div className="flex min-w-0 items-center">
                        <select
                          className="field min-w-0 flex-1 !bg-card pr-6 text-sm"
                          aria-label={`${p.workStepPer} ${i + 1}`}
                          value={ws.per}
                          onChange={(e) => editWs({ per: e.target.value as WorkStepPer })}
                        >
                          {perOptions.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt === "unit" ? p.workPer.unit.replace("{unit}", unitWord) : p.workPer.order}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        className="btn-icon min-h-11 text-muted"
                        aria-label={`${p.removeWorkStep} ${i + 1}`}
                        onClick={() => set({ workSteps: form.workSteps.filter((_, j) => j !== i) })}
                      >
                        <X aria-hidden className="size-4" />
                      </button>
                    </Fragment>
                  );
                })}
              </div>
            </>
          ) : null}
          {/* Add sits right under the last step, above the total line. */}
          {form.workSteps.length < 30 ? (
            <button
              type="button"
              className="inline-flex min-h-9 items-center gap-1 self-start text-sm font-semibold text-accent"
              onClick={() => set({ workSteps: [...form.workSteps, { name: "", hours: "", per: "unit" }] })}
            >
              <Plus aria-hidden className="size-4" />
              {p.addWorkStep}
            </button>
          ) : null}
          {/* One total line: the hours of one unit, and the hours once per order. */}
          {form.workSteps.length > 0 && (gain.perUnitHours > 0 || gain.fixedOrderHours > 0) ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[10px] bg-inset px-3 py-2 text-sm tabular-nums">
              {gain.perUnitHours > 0 ? (
                <span>{p.sumUnit.replace("{unit}", unitWord).replace("{hours}", String(gain.perUnitHours))}</span>
              ) : (
                <span>{p.sumOrderOnly.replace("{hours}", String(gain.fixedOrderHours))}</span>
              )}
              {gain.perUnitHours > 0 && gain.fixedOrderHours > 0 ? (
                <span className="text-muted">{p.sumOrder.replace("{hours}", String(gain.fixedOrderHours))}</span>
              ) : null}
            </div>
          ) : null}
          {fieldError("workStep")}
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">{p.pricesPerUnit.replace("{unit}", unitWord)}</legend>
          <span className="-mt-1 text-xs text-muted">{p.pricesPerUnitHint.replace("{unit}", unitWord)}</span>
          <div className="grid grid-cols-[3rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2.5">
            <span />
            <span className="text-xs text-muted">{p.price}</span>
            <span className="text-xs text-muted">{p.min}</span>
            <span className="text-sm font-bold">PKR</span>
            {box("pkr", "price", p.price, Boolean(shown.pkr))}
            {box("pkr", "min", p.min, Boolean(shown.pkr))}
            <span className="text-sm font-bold">USD</span>
            {box("usd", "price", p.price, Boolean(shown.usd))}
            {box("usd", "min", p.min, Boolean(shown.usd))}
          </div>
          <span className="text-xs text-muted">
            {costs.usdRate != null && costs.markup != null ? `${p.usdAuto.replace("{pct}", String(costs.markup))} ` : ""}
            {p.pkrEmpty}
          </span>
          {/* Old USD that no longer matches PKR + abroad %: one tap fills it again. */}
          {usdOff ? (
            <button type="button" className="self-start text-xs font-semibold text-accent underline underline-offset-2"
              onClick={() => {
                setOwnUsd({ price: false, min: false });
                set({ usd: { price: String(usdOff.price ?? form.usd.price), min: String(usdOff.min ?? form.usd.min) } });
              }}>
              {p.usdRefill.replace("{price}", `$${usdOff.price ?? form.usd.price}`).replace("{min}", `$${usdOff.min ?? form.usd.min}`)}
            </button>
          ) : null}
          {fieldError("usd")}
          {fieldError("pkr")}

          <div className="mt-1 flex flex-col gap-1 rounded-[10px] bg-inset px-3 py-2.5 text-[13.5px]">
            {costs.perHour == null ? (
              <span className="text-muted">{p.noCost}</span>
            ) : gain.cost === null && gain.fixedOrderCost != null ? (
              <span>
                {p.fixedOrderCost.replace("{hours}", String(gain.fixedOrderHours)).replace("{cost}", rs(gain.fixedOrderCost))}
              </span>
            ) : gain.cost === null ? (
              <span className="text-muted">{p.noHours}</span>
            ) : (
              <>
                <span>
                  {p.costLine
                    .replace("{unit}", unitWord)
                    .replace("{cost}", rs(gain.cost))
                    .replace("{hours}", String(gain.perUnitHours))
                    .replace("{rate}", rs(costs.perHour ?? 0))}
                </span>
                {gain.fixedOrderHours > 0 && gain.fixedOrderCost != null ? (
                  <span className="text-muted">
                    {p.fixedOrderCost.replace("{hours}", String(gain.fixedOrderHours)).replace("{cost}", rs(gain.fixedOrderCost))}
                  </span>
                ) : null}
                {gain.pkr && gain.pkr.gain >= 0 ? (
                  <span className="font-semibold text-ok">{p.profitPkr.replace("{min}", rs(gain.pkr.min)).replace("{gain}", rs(gain.pkr.gain)).replace("{pct}", String(gain.pkr.pct))}</span>
                ) : null}
                {gain.usd && gain.usd.gain >= 0 ? (
                  <span className="font-semibold text-ok">
                    {p.profitUsd.replace("{min}", usd(gain.usd.min)).replace("{inRs}", rs(gain.usd.inRs)).replace("{gain}", rs(gain.usd.gain)).replace("{pct}", String(gain.usd.pct))}
                  </span>
                ) : null}
                {costs.usdRate == null ? <span className="text-muted">{p.noRate}</span> : null}
              </>
            )}
          </div>
          {gain.pkr && gain.pkr.gain < 0 ? (
            <p className="flex items-start gap-2 rounded-[10px] border border-warn-line bg-warn-soft px-3 py-2.5 text-[13px] text-warn-text">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
              {p.lossPkr
                .replace("{min}", rs(gain.pkr.min))
                .replaceAll("{unit}", unitWord)
                .replaceAll("{cost}", rs(gain.cost ?? 0))
                .replace("{loss}", rs(-gain.pkr.gain))}
            </p>
          ) : null}
          {gain.usd && gain.usd.gain < 0 && !(gain.pkr && gain.pkr.gain < 0) ? (
            <p className="flex items-start gap-2 rounded-[10px] border border-warn-line bg-warn-soft px-3 py-2.5 text-[13px] text-warn-text">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
              {p.lossUsd
                .replace("{min}", usd(gain.usd.min))
                .replace("{inRs}", rs(gain.usd.inRs))
                .replace("{rate}", rs(costs.usdRate ?? 0))
                .replaceAll("{unit}", unitWord)
                .replace("{cost}", rs(gain.cost ?? 0))
                .replace("{loss}", rs(-gain.usd.gain))
                .replace("{need}", usd(Math.ceil((gain.cost ?? 0) / (costs.usdRate ?? 1))))}
            </p>
          ) : null}
        </fieldset>

        {/* Everything below is for the rare services: packages, file types, visibility. */}
        <button
          type="button"
          className="inline-flex min-h-9 items-center gap-1 self-start text-sm font-semibold text-accent"
          aria-expanded={showMore}
          onClick={() => setMore(!showMore)}
        >
          <ChevronDown aria-hidden className={`size-4 transition-transform ${showMore ? "rotate-180" : ""}`} />
          {showMore ? p.less : p.more}
        </button>

        {showMore ? (
          <>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">{p.packages}</legend>
          <span className="-mt-1 text-xs text-muted">{p.packagesHint}</span>
          {form.steps.length > 0 ? (
            <div className="grid grid-cols-[4.5rem_4.5rem_minmax(0,1fr)_2.75rem] items-center gap-x-2.5 gap-y-2">
              <span className="text-xs text-muted">{p.packageFrom.replace("{unit}", pluralWord)}</span>
              <span className="text-xs text-muted">{p.discount}</span>
              <span className="text-xs text-muted">{p.priceEach}</span>
              <span />
              {form.steps.map((step, i) => {
                const pct = parseMoney(step.pct);
                const ok = pct !== null && pct > 0 && pct < 100;
                const pkr = parseMoney(form.pkr.price);
                const dollar = parseMoney(form.usd.price);
                const bad = below.has(i);
                const edit = (patch: Partial<typeof step>) => set({ steps: form.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
                return (
                  <div key={i} className="contents">
                    <input
                      className="field w-full !bg-card tabular-nums"
                      inputMode="numeric"
                      placeholder={p.packageFromPh}
                      aria-label={`${p.packageFrom.replace("{unit}", pluralWord)} ${i + 1}`}
                      value={step.qty}
                      aria-invalid={Boolean(shown.step)}
                      onChange={(e) => edit({ qty: e.target.value })}
                    />
                    <span className="relative">
                      <input
                        className="field w-full !bg-card pr-7 tabular-nums"
                        inputMode="decimal"
                        placeholder={p.discountPh}
                        aria-label={`${p.discount} ${i + 1}`}
                        value={step.pct}
                        aria-invalid={bad || Boolean(shown.step)}
                        onChange={(e) => edit({ pct: e.target.value })}
                      />
                      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">%</span>
                    </span>
                    <span className={`text-[13px] leading-snug tabular-nums ${bad ? "font-semibold text-accent" : ""}`}>
                      {ok && pkr !== null && form.pkr.price.trim() ? (
                        <span className="block">
                          <s className="text-muted">{rs(pkr)}</s> <b>{rs(stepPrice(pkr, pct))}</b>
                        </span>
                      ) : null}
                      {ok && dollar !== null ? (
                        <span className="block">
                          <s className="text-muted">{usd(dollar)}</s> <b>{usd(stepPrice(dollar, pct))}</b>
                        </span>
                      ) : null}
                      {!ok ? <span className="text-muted">—</span> : null}
                    </span>
                    <button
                      type="button"
                      className="btn-icon min-h-11 text-muted"
                      aria-label={`${p.removeStep} ${i + 1}`}
                      onClick={() => set({ steps: form.steps.filter((_, j) => j !== i) })}
                    >
                      <X aria-hidden className="size-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}
          {form.steps.length < 10 ? (
            <button
              type="button"
              className="inline-flex min-h-9 items-center gap-1 self-start text-sm font-semibold text-accent"
              onClick={() => set({ steps: [...form.steps, { qty: "", pct: "" }] })}
            >
              <Plus aria-hidden className="size-4" />
              {p.addStep}
            </button>
          ) : null}
          <span className={`text-xs ${below.size > 0 ? "font-semibold text-accent" : "text-muted"}`}>{below.size > 0 ? p.errors.stepBelowMin : p.stepRule}</span>
          {fieldError("step")}
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">{p.files}</legend>
          <span className="-mt-1 text-xs text-muted">{p.filesHint}</span>
          {form.outputs.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {form.outputs.map((o) => (
                <li key={o} className="inline-flex items-center gap-1 rounded-full bg-soft py-0.5 pr-1 pl-3 text-sm">
                  {o}
                  <button
                    type="button"
                    className="inline-flex size-7 items-center justify-center rounded-full text-muted hover:text-accent"
                    aria-label={p.removeFile.replace("{name}", o)}
                    onClick={() => set({ outputs: form.outputs.filter((x) => x !== o) })}
                  >
                    <X aria-hidden className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2">
            <input
              className="field min-w-0 flex-1 !bg-card"
              value={newFile}
              maxLength={40}
              placeholder={p.filePh}
              aria-label={p.files}
              onChange={(e) => setNewFile(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addFile();
                }
              }}
            />
            <button type="button" className="btn-ghost btn-compact flex-none" disabled={!newFile.trim()} onClick={addFile}>
              <Plus aria-hidden className="size-4" />
              {p.addFile}
            </button>
          </div>
        </fieldset>

        <div className="flex items-center justify-between gap-3">
          <span>
            <span className="block font-semibold">{p.showNew}</span>
            <span className="text-xs text-muted">{p.showNewHint}</span>
          </span>
          <button type="button" role="switch" className="switch" aria-checked={form.active} aria-label={p.showNew} onClick={() => set({ active: !form.active })}>
            <span />
          </button>
        </div>
          </>
        ) : null}

        <div role="status" className="empty:hidden">
          {failed ? <p className="rounded-[10px] bg-soft p-3 text-sm font-semibold">{p.errors[failed]}</p> : null}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
          {onDelete ? (
            <button type="button" className="mr-auto min-h-11 text-sm font-semibold text-danger underline underline-offset-2" onClick={onDelete}>
              {t.rates.deleteService}
            </button>
          ) : (
            <span className="mr-auto" />
          )}
          <button type="button" className="btn-ghost btn-compact" onClick={() => closeDialog(ref.current)}>{p.cancel}</button>
          <button type="submit" className="btn btn-compact" disabled={busy} aria-busy={busy}>{p.save}</button>
        </div>
      </form>
    </dialog>
  );
}
