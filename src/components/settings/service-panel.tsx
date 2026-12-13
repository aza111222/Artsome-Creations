"use client";

import { openDialog, closeDialog, onDialogCancel, shake, SlideGroup } from "@/lib/motion";
import { Plus, Search, TriangleAlert, X, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { parseMoney } from "@/lib/rates";
import { ARTIST_DAY_HOURS, profitLevel, profitPct, suggestPrice } from "@/lib/profit";
import { basisFor, hoursText, TASK_PARTS, type Task } from "@/lib/tasks";
import {
  checkForm,
  examplesPayload,
  profit,
  serviceError,
  stepFromTask,
  stepPrice,
  stepsBelowMin,
  toPayload,
  toUsd,
  type Costs,
  type MoneyDraft,
  type ServiceForm,
  type Unit,
} from "@/lib/service-form";
import { RemoveButton } from "@/components/remove-button";
import { SwipeRow } from "@/components/swipe-row";
import { createClient } from "@/lib/supabase/client";

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;
const usd = (n: number) => `$${n.toLocaleString("en-US", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Add / Edit service, as a side panel from the right (full screen on a phone).
 * A native modal dialog keeps focus inside and closes on Escape.
 */
export function ServicePanel({
  form: start,
  costs,
  tasks,
  onClose,
  onSaved,
  onDelete,
}: {
  form: ServiceForm;
  costs: Costs;
  tasks: Task[];
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
}) {
  const { t } = useLanguage();
  const p = t.rates.panel;
  const ref = useRef<HTMLDialogElement>(null);
  // Revision time is one studio number (Services page), not a field here.
  const [form, setForm] = useState<ServiceForm>(() => ({ ...start, buffer: String(costs.revisionPct ?? start.buffer) }));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<keyof typeof p.errors | null>(null);
  // USD the Owner typed himself in this sheet stays; otherwise USD always follows PKR (+ abroad %).
  const [ownUsd, setOwnUsd] = useState<Record<keyof MoneyDraft, boolean>>({ price: false, min: false, order: false, orderMin: false });
  // Package discount, file types and visibility stay folded away until needed (or a package step is wrong).
  const [more, setMore] = useState(false);
  const [usdOpen, setUsdOpen] = useState(false);
  const [editEx, setEditEx] = useState(false);
  // The list of Tasks to pick a step from: "unit" steps (every second / piece) or "order" (setup, once).
  const [picker, setPicker] = useState<"unit" | "order" | null>(null);
  const [pickQuery, setPickQuery] = useState("");
  const [pickPart, setPickPart] = useState<(typeof TASK_PARTS)[number] | "all">("all");
  // The Roman Urdu name is optional: folded away unless it already has one.
  const [urOpen, setUrOpen] = useState(form.nameUr.trim() !== "");

  useEffect(() => {
    const dialog = ref.current;
    openDialog(dialog);
  }, []);

  // A removed step comes back with Undo for a few seconds (nothing is saved until Save).
  const [undo, setUndo] = useState<{ name: string; restore: () => void } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(undoTimer.current), []);
  const offerUndo = (name: string, restore: () => void) => {
    clearTimeout(undoTimer.current);
    setUndo({ name, restore });
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
  };
  const removeWork = (i: number) => {
    const item = form.workSteps[i];
    set({ workSteps: form.workSteps.filter((_, j) => j !== i) });
    offerUndo(item.name.trim() || p.workStepName, () => setForm((f) => ({ ...f, workSteps: [...f.workSteps.slice(0, i), item, ...f.workSteps.slice(i)] })));
  };
  const removePackage = (i: number) => {
    const item = form.steps[i];
    set({ steps: form.steps.filter((_, j) => j !== i) });
    offerUndo(p.packages, () => setForm((f) => ({ ...f, steps: [...f.steps.slice(0, i), item, ...f.steps.slice(i)] })));
  };

  const set = (patch: Partial<ServiceForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFailed(null);
  };
  const errors = checkForm(form);
  const usdWant = {
    price: toUsd(parseMoney(form.pkr.price), costs),
    min: toUsd(parseMoney(form.pkr.min), costs),
    order: toUsd(parseMoney(form.pkr.order), costs),
    orderMin: toUsd(parseMoney(form.pkr.orderMin), costs),
  };
  const MONEY_FIELDS = ["price", "min", "order", "orderMin"] as const;
  const usdOff = MONEY_FIELDS.some((f) => usdWant[f] != null && parseMoney(form.usd[f]) !== usdWant[f]) ? usdWant : null;
  const shown = tried ? errors : {};
  const below = new Set(stepsBelowMin(form));
  const showMore = more || below.size > 0 || Boolean(errors.step);
  const showUsd = usdOpen || Boolean(tried && errors.usd);
  const gain = profit(form, costs);
  // What the studio's revision time adds to the cost, per unit and for the setup.
  const revisionCost = {
    unit: costs.perHour != null ? (gain.unitHours - gain.perUnitHours) * costs.perHour : 0,
    order: costs.perHour != null ? (gain.orderHours - gain.fixedOrderHours) * costs.perHour : 0,
  };
  // A small sample order, so the Owner sees what a real one takes: 10 seconds, 5 pieces or 1 minute, with one artist.
  const sampleQty = form.unit === "second" ? 10 : form.unit === "each" ? 5 : 1;
  const sampleHours = Math.round((sampleQty * gain.unitHours + gain.orderHours) * 10) / 10;
  const sample =
    gain.unitHours + gain.orderHours > 0
      ? {
          qty: sampleQty,
          hours: sampleHours,
          days: Math.max(1, Math.ceil(sampleHours / ARTIST_DAY_HOURS)),
          cost: costs.perHour != null ? Math.round(sampleQty * (gain.cost ?? 0) + (gain.orderCost ?? 0)) : null,
        }
      : null;
  // One picker for every step: the service's own kind (every second / piece) and setup steps (once per order).
  const pickable = tasks.filter((x) => (x.basis === "order" || x.basis === basisFor(form.unit)) && !form.workSteps.some((w) => w.taskId === x.id));
  const needle = pickQuery.trim().toLowerCase();
  const available = picker
    ? pickable.filter((x) => (pickPart === "all" || x.part === pickPart) && (!needle || x.name.toLowerCase().includes(needle)))
    : [];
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
      const db = createClient();
      const { data: key, error } = await db.rpc("save_service", { p: toPayload(form) });
      if (error) setFailed(serviceError(error));
      else {
        // Examples are saved only when they changed (and only after the service itself is saved).
        const now = JSON.stringify(examplesPayload(form.examples));
        if (now !== JSON.stringify(examplesPayload(start.examples)) && typeof key === "string") {
          const saved = await db.rpc("save_difficulty_examples", { p_service: key, p: examplesPayload(form.examples) });
          if (saved.error) return void (setFailed("unknown"), setBusy(false));
        }
        onSaved();
      }
    } catch {
      setFailed("unknown");
    }
    setBusy(false);
  }

  // Typing PKR fills USD (+ abroad %), unless the Owner typed USD himself in this sheet.
  const changePkr = (field: keyof MoneyDraft, value: string) => {
    const follow = !ownUsd[field];
    const after = toUsd(parseMoney(value), costs);
    set({ pkr: { ...form.pkr, [field]: value }, ...(follow && after != null ? { usd: { ...form.usd, [field]: String(after) } } : {}) });
  };

  const box = (cur: "usd" | "pkr", field: keyof MoneyDraft, label: string, invalid: boolean) => (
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
            changePkr(field, value);
          }}
        />
      </span>
    </label>
  );

  // Setup row shows when the service has once-per-order steps or already has a setup price.
  const showSetup = gain.fixedOrderHours > 0 || form.pkr.order.trim() !== "" || form.usd.order.trim() !== "";
  // Profit under a price box: green from 30%, yellow from 15%, red below.
  const profitLine = (price: number | null, cost: number | null) => {
    if (price == null || cost == null || cost <= 0) return <span />;
    const pct = profitPct(price, cost);
    const level = profitLevel(pct);
    return (
      <span className={`text-xs font-semibold tabular-nums ${level === "good" ? "text-ok" : level === "mid" ? "text-warn-text" : "text-danger"}`}>
        {p.profitPct.replace("{pct}", String(pct))}
      </span>
    );
  };
  // Price that earns the studio's target profit (rounded up to the next 100), when it differs from what is typed.
  const target = costs.targetProfit ?? null;
  const suggestion =
    target != null && gain.cost != null
      ? {
          unit: (() => {
            const want = suggestPrice(gain.cost, target);
            const typed = parseMoney(form.pkr.price);
            return want != null && (typed == null || typed < want) ? want : null;
          })(),
          order: (() => {
            const want = gain.orderCost != null ? suggestPrice(gain.orderCost, target) : null;
            const typed = parseMoney(form.pkr.order);
            return showSetup && want != null && (typed == null || typed < want) ? want : null;
          })(),
        }
      : null;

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
        <div className="-mt-2 flex flex-col gap-1.5">
          <button
            type="button"
            aria-expanded={urOpen}
            className="flex min-h-9 items-center justify-between gap-2 text-left text-sm font-semibold"
            onClick={() => setUrOpen((v) => !v)}
          >
            <span>
              {p.nameUr} <span className="font-normal text-muted">· {p.nameUrOptional}</span>
            </span>
            <ChevronDown aria-hidden className={`size-4 text-muted transition-transform ${urOpen ? "rotate-180" : ""}`} />
          </button>
          {urOpen ? (
            <label className="flex flex-col gap-1.5">
              <span className="sr-only">{p.nameUr}</span>
              <input className="field !bg-card" value={form.nameUr} maxLength={60} placeholder={form.name} onChange={(e) => set({ nameUr: e.target.value })} />
              <span className="text-xs text-muted">{p.nameUrHint}</span>
            </label>
          ) : null}
        </div>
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
          <legend className="text-lg font-semibold">{p.workSteps}</legend>
          <span className="-mt-1 text-xs text-muted">{p.workStepsHint}</span>
          {form.workSteps.length > 0 ? (
            <ul className="flex flex-col">
              {form.workSteps.map((ws, i) => {
                const task = ws.taskId ? tasks.find((x) => x.id === ws.taskId) : undefined;
                const hoursUnit = ws.per === "order" ? "" : t.tasks.hoursUnit[basisFor(form.unit)];
                return (
                  <li key={ws.taskId ?? `${ws.name}-${i}`} className="border-b border-line/60 last:border-b-0">
                    <SwipeRow label={p.swipeRemove} onRemove={() => removeWork(i)}>
                      <div className="flex min-h-11 items-center gap-2 py-1">
                        <span className="min-w-0 flex-1">
                          <span className="font-semibold">{ws.name}</span>
                          {task ? <span className="ml-2 inline-flex rounded-full bg-soft px-2 py-0.5 align-middle text-xs text-muted">{t.tasks.parts[task.part]}</span> : null}
                          {ws.per === "order" ? <span className="ml-1.5 text-xs text-muted">{p.onceTag}</span> : null}
                        </span>
                        <span className="flex-none text-sm tabular-nums text-muted">{`${ws.hours} h${hoursUnit}`}</span>
                        <span className="hidden md:inline-flex">
                          <RemoveButton label={`${p.removeWorkStep} ${i + 1}`} onClick={() => removeWork(i)} />
                        </span>
                      </div>
                    </SwipeRow>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={`text-sm ${shown.workStep ? "font-bold text-accent" : "text-muted"}`}>{p.stepsNone}</p>
          )}
          {form.workSteps.length > 0 ? <span className="text-xs text-muted md:hidden">{p.swipeHint}</span> : null}

          {/* Steps come from the Tasks library: pick one, its hours follow the task. */}
          {form.workSteps.length < 30 ? (
            <button
              type="button"
              className="inline-flex min-h-9 items-center gap-1 self-start text-sm font-semibold text-accent"
              aria-expanded={picker !== null}
              onClick={() => {
                setPicker(picker ? null : "unit");
                setPickQuery("");
                setPickPart("all");
              }}
            >
              <Plus aria-hidden className="size-4" />
              {p.addStepBtn}
            </button>
          ) : null}
          {picker ? (
            <div className="enter flex flex-col gap-2 rounded-[10px] border border-line p-2.5">
              <div className="flex items-center gap-2">
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">{p.searchSteps}</span>
                  <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                  <input autoFocus className="field w-full !pl-9" value={pickQuery} placeholder={p.searchSteps} onChange={(e) => setPickQuery(e.target.value)} />
                </label>
                <button type="button" className="btn-icon text-muted" aria-label={p.close} onClick={() => setPicker(null)}>
                  <X aria-hidden className="size-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(["all", ...TASK_PARTS] as const).map((part) => (
                  <button
                    key={part}
                    type="button"
                    aria-pressed={pickPart === part}
                    className={`rounded-full border px-3 py-1 text-xs ${pickPart === part ? "border-accent/40 bg-soft font-semibold text-accent" : "border-line text-muted"}`}
                    onClick={() => setPickPart(part)}
                  >
                    {part === "all" ? p.pickAll : t.tasks.parts[part]}
                  </button>
                ))}
              </div>
              {/* The list scrolls inside the box (wheel, trackpad and touch), with a thin bar that shows on hover. */}
              <div className="thin-scroll max-h-56 overflow-y-auto overscroll-contain">
                {available.length === 0 ? (
                  <p className="p-2 text-sm text-muted">{pickable.length > 0 ? t.tasks.noMatch : tasks.length > 0 ? p.pickAllAdded : p.pickNone}</p>
                ) : (
                  available.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 text-left hover:bg-soft"
                      onClick={() => {
                        set({ workSteps: [...form.workSteps, stepFromTask(task)] });
                        setPicker(null);
                      }}
                    >
                      <span className="min-w-0 truncate">
                        {task.name}
                        {task.basis === "order" ? <span className="ml-1.5 text-xs text-muted">{p.onceTag}</span> : null}
                      </span>
                      <span className="flex-none text-sm tabular-nums text-muted">{hoursText(task, t.tasks.hoursUnit)}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : null}
          {/* One box: the hours and what they cost, per unit and once per order; revisions are a studio number. */}
          {form.workSteps.length > 0 && (gain.perUnitHours > 0 || gain.fixedOrderHours > 0) ? (
            <div className="flex flex-col gap-1 rounded-[10px] bg-inset px-3 py-2 text-sm tabular-nums">
              {gain.perUnitHours > 0 ? (
                <span>
                  {costs.perHour != null
                    ? p.sumCostUnit
                        .replace("{unit}", unitWord)
                        .replace("{hours}", String(gain.unitHours))
                        .replace("{cost}", rs(gain.cost ?? 0))
                    : p.sumUnit.replace("{unit}", unitWord).replace("{hours}", String(gain.perUnitHours))}
                </span>
              ) : null}
              {gain.fixedOrderHours > 0 ? (
                <span>
                  {costs.perHour != null
                    ? p.sumCostOrder.replace("{hours}", String(gain.orderHours)).replace("{cost}", rs(gain.orderCost ?? 0))
                    : p.sumOrder.replace("{hours}", String(gain.fixedOrderHours))}
                </span>
              ) : null}
              {costs.perHour != null && gain.bufferPct > 0 ? (
                <span className="text-muted">
                  {p.sumRevisions
                    .replace("{pct}", String(gain.bufferPct))
                    .replace("{unitCost}", `${rs(revisionCost.unit)} ${p.per} ${unitWord}`)
                    .replace("{setup}", gain.fixedOrderHours > 0 ? p.sumRevisionsSetup.replace("{cost}", rs(revisionCost.order)) : "")}
                </span>
              ) : null}
              {sample ? (
                <span className="text-muted">
                  {p.sumSample
                    .replace("{n}", String(sample.qty))
                    .replace("{units}", pluralWord)
                    .replace("{hours}", String(sample.hours))
                    .replace("{days}", String(sample.days))
                    .replace("{cost}", sample.cost == null ? "—" : rs(sample.cost))}
                </span>
              ) : null}
            </div>
          ) : null}
          {fieldError("workStep")}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-lg font-semibold">{p.prices}</legend>

          {/* PKR is the price list; profit shows right under each box. */}
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-2.5 gap-y-1">
            <span />
            <span className="text-xs text-muted">{p.price}</span>
            <span className="text-xs text-muted">{p.min}</span>
            <b className="pt-3 text-sm leading-tight">{p.priceRowUnit.replace("{unit}", unitWord)}</b>
            {box("pkr", "price", p.price, Boolean(shown.pkr))}
            {box("pkr", "min", p.min, Boolean(shown.pkr))}
            <span />
            {profitLine(parseMoney(form.pkr.price), gain.cost)}
            {profitLine(parseMoney(form.pkr.min), gain.cost)}
            {showSetup ? (
              <>
                <b className="pt-3 text-sm leading-tight">
                  {p.setup}
                  <span className="block text-xs font-normal text-muted">{p.once}</span>
                </b>
                {box("pkr", "order", p.price, Boolean(shown.order))}
                {box("pkr", "orderMin", p.min, Boolean(shown.order))}
                <span />
                {profitLine(parseMoney(form.pkr.order), gain.orderCost)}
                {profitLine(parseMoney(form.pkr.orderMin), gain.orderCost)}
              </>
            ) : null}
          </div>
          <span className="text-xs text-muted">{p.pkrEmpty}</span>
          {fieldError("pkr")}
          {fieldError("order")}

          {/* The price that would earn the studio's target profit. */}
          {suggestion && (suggestion.unit != null || suggestion.order != null) ? (
            <div className="flex flex-col gap-0.5 rounded-[10px] bg-inset px-3 py-2.5 text-sm">
              <div className="flex items-center gap-2.5">
                <span className="min-w-0 flex-1 tabular-nums">
                  {p.suggest.replace("{pct}", String(costs.targetProfit))}{" "}
                  {suggestion.unit != null ? <b>{`${rs(suggestion.unit)} ${p.per} ${unitWord}`}</b> : null}
                  {suggestion.unit != null && suggestion.order != null ? ", " : ""}
                  {suggestion.order != null ? <b>{`${rs(suggestion.order)} ${p.setup.toLowerCase()}`}</b> : null}
                </span>
                <button
                  type="button"
                  className="min-h-9 flex-none text-sm font-semibold text-accent"
                  onClick={() => {
                    if (suggestion.unit != null) changePkr("price", String(suggestion.unit));
                    if (suggestion.order != null) changePkr("order", String(suggestion.order));
                  }}
                >
                  {p.use}
                </button>
              </div>
              <span className="text-xs text-muted">{p.studioTarget.replace("{pct}", String(costs.targetProfit))}</span>
            </div>
          ) : null}

          {/* USD follows PKR; it stays one quiet line until the Owner wants to change it. */}
          <div className="flex flex-col gap-1 text-sm leading-snug tabular-nums">
            <div className="flex items-center justify-between gap-2.5">
              <span className="min-w-0 flex-1 text-muted">{p.usdFollows.replace("{pct}", String(costs.markup ?? 0))}</span>
              <button type="button" className="min-h-9 flex-none text-sm font-semibold text-accent" aria-expanded={showUsd} onClick={() => setUsdOpen(!showUsd)}>
                {showUsd ? p.usdHide : p.change}
              </button>
            </div>
            {parseMoney(form.usd.price) != null ? (
              <>
                <div className="flex justify-between gap-3">
                  <span>{p.priceRowUnit.replace("{unit}", unitWord)}</span>
                  <span>
                    {usd(parseMoney(form.usd.price)!)} <span className="text-muted">· {p.min.toLowerCase()} {usd(parseMoney(form.usd.min) ?? 0)}</span>
                  </span>
                </div>
                {showSetup && parseMoney(form.usd.order) != null ? (
                  <div className="flex justify-between gap-3">
                    <span>{p.setup}</span>
                    <span>
                      {usd(parseMoney(form.usd.order)!)} <span className="text-muted">· {p.min.toLowerCase()} {usd(parseMoney(form.usd.orderMin) ?? 0)}</span>
                    </span>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
          {showUsd ? (
            <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2">
              <span />
              <span className="text-xs text-muted">{p.price}</span>
              <span className="text-xs text-muted">{p.min}</span>
              <b className="text-sm">USD</b>
              {box("usd", "price", p.price, Boolean(shown.usd))}
              {box("usd", "min", p.min, Boolean(shown.usd))}
              {showSetup ? (
                <>
                  <b className="text-sm leading-tight">USD {p.setup.toLowerCase()}</b>
                  {box("usd", "order", p.price, Boolean(shown.order))}
                  {box("usd", "orderMin", p.min, Boolean(shown.order))}
                </>
              ) : null}
            </div>
          ) : null}
          {/* Old USD that no longer matches PKR + abroad %: one tap fills it again. */}
          {usdOff ? (
            <button type="button" className="self-start text-xs font-semibold text-accent underline underline-offset-2"
              onClick={() => {
                setOwnUsd({ price: false, min: false, order: false, orderMin: false });
                set({
                  usd: {
                    price: String(usdOff.price ?? form.usd.price),
                    min: String(usdOff.min ?? form.usd.min),
                    order: String(usdOff.order ?? form.usd.order),
                    orderMin: String(usdOff.orderMin ?? form.usd.orderMin),
                  },
                });
              }}>
              {p.usdRefill.replace("{price}", `$${usdOff.price ?? form.usd.price}`).replace("{min}", `$${usdOff.min ?? form.usd.min}`)}
            </button>
          ) : null}
          {fieldError("usd")}

          {costs.perHour == null ? <p className="text-xs text-muted">{p.noCost}</p> : null}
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
          {gain.pkrOrder && gain.pkrOrder.gain < 0 ? (
            <p className="flex items-start gap-2 rounded-[10px] border border-warn-line bg-warn-soft px-3 py-2.5 text-[13px] text-warn-text">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
              {p.lossOrderPkr.replace("{min}", rs(gain.pkrOrder.min)).replace("{cost}", rs(gain.orderCost ?? 0)).replace("{loss}", rs(-gain.pkrOrder.gain))}
            </p>
          ) : null}
        </fieldset>

        {/* One example per Part and level, so a Salesperson picks the right difficulty. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="text-lg font-semibold">{p.difficulty}</legend>
          {costs.difficultyMedium != null && costs.difficultyHard != null ? (
            <span className="-mt-1 text-xs text-muted">
              {p.difficultyHint.replace("{medium}", String(costs.difficultyMedium)).replace("{hard}", String(costs.difficultyHard))}
            </span>
          ) : null}
          {editEx ? (
            <div className="flex flex-col gap-3">
              {TASK_PARTS.map((part) => (
                <div key={part} className="flex flex-col gap-1.5">
                  <b className="text-sm">{t.tasks.parts[part]}</b>
                  {(["simple", "medium", "hard"] as const).map((level) => (
                    <label key={level} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2">
                      <span className="text-xs text-muted">{p.levels[level]}</span>
                      <input
                        className="field !bg-card"
                        maxLength={160}
                        placeholder={p.examplePh}
                        aria-label={`${t.tasks.parts[part]} ${p.levels[level]}`}
                        value={form.examples[part][level]}
                        onChange={(e) => set({ examples: { ...form.examples, [part]: { ...form.examples[part], [level]: e.target.value } } })}
                      />
                    </label>
                  ))}
                </div>
              ))}
            </div>
          ) : examplesPayload(form.examples).length > 0 ? (
            <div className="flex flex-col gap-1.5 rounded-[10px] bg-inset px-3 py-2 text-sm">
              {examplesPayload(form.examples).map((e) => (
                <div key={e.part}>
                  <b>{t.tasks.parts[e.part]}</b>{" "}
                  <span className="text-muted">
                    {(["simple", "medium", "hard"] as const)
                      .filter((level) => e[level].trim())
                      .map((level) => `${p.levels[level]}: ${e[level].trim()}`)
                      .join(" · ")}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">{p.noExamples}</p>
          )}
          <button type="button" className="min-h-9 self-start text-sm font-semibold text-accent" onClick={() => setEditEx(!editEx)}>
            {editEx ? p.doneExamples : p.editExamples}
          </button>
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
                    <RemoveButton label={`${p.removeStep} ${i + 1}`} onClick={() => removePackage(i)} />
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
          {undo ? (
            <p className="flex items-center gap-3 rounded-[10px] bg-text px-3.5 py-2 text-sm text-card">
              <span className="min-w-0 flex-1 truncate">{p.removed.replace("{name}", undo.name)}</span>
              <button
                type="button"
                className="min-h-9 flex-none px-2 font-bold text-[#ffb59a]"
                onClick={() => {
                  undo.restore();
                  clearTimeout(undoTimer.current);
                  setUndo(null);
                }}
              >
                {p.undo}
              </button>
            </p>
          ) : null}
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
