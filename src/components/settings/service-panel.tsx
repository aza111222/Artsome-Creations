"use client";

import { shake, SlideGroup } from "@/lib/motion";
import { ArrowLeft, Check, ChevronRight, Plus, Search, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLanguage } from "@/lib/i18n";
import { parseMoney } from "@/lib/rates";
import { ARTIST_DAY_HOURS, profitPct, suggestPrice } from "@/lib/profit";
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
import { DifficultyPanel } from "./difficulty-panel";

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;
const usd = (n: number) => `$${n.toLocaleString("en-US", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A white card of the edit page: a header row (title + its action) and the body. */
function Card({ title, action, children, className = "" }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col gap-4 rounded-[20px] border border-line bg-card p-4 sm:p-5 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Add / Edit service, as a full page in place of the Services list.
 * Single column of cards (Basics, Work steps, Price, more) and a Summary on the right that stays in view.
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
  const g = p.page;
  const ref = useRef<HTMLFormElement>(null);
  // Revision time is one studio number (Services page), not a field here.
  const [first, setFirst] = useState<ServiceForm>(() => ({ ...start, buffer: String(costs.revisionPct ?? start.buffer) }));
  const [form, setForm] = useState<ServiceForm>(first);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<keyof typeof p.errors | null>(null);
  // USD the Owner typed himself on this page stays; otherwise USD always follows PKR (+ abroad %).
  const [ownUsd, setOwnUsd] = useState<Record<keyof MoneyDraft, boolean>>({ price: false, min: false, order: false, orderMin: false });
  // Package discount, file types and visibility stay folded away until needed (or a package step is wrong).
  const [more, setMore] = useState(false);
  const [usdOpen, setUsdOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [pickQuery, setPickQuery] = useState("");
  const [pickPart, setPickPart] = useState<(typeof TASK_PARTS)[number] | "all">("all");
  const lowest = costs.lowestProfit ?? 15;
  const [quick, setQuick] = useState(String(costs.targetProfit ?? 30));

  // The page opens at its top (the app scrolls inside its main area, not the window).
  useEffect(() => {
    window.scrollTo({ top: 0 });
    for (let el = ref.current?.parentElement; el; el = el.parentElement) if (el.scrollTop > 0) el.scrollTop = 0;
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
  const dirty = JSON.stringify(form) !== JSON.stringify(first);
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
  // A sample order, so the Owner sees what a real one takes: 10 seconds or 10 items (1 minute), with one artist.
  const sampleQty = form.unit === "minute" ? 1 : 10;
  const sampleHours = Math.round((sampleQty * gain.unitHours + gain.orderHours) * 10) / 10;
  const sample =
    gain.unitHours + gain.orderHours > 0
      ? {
          hours: sampleHours,
          days: Math.max(1, Math.ceil(sampleHours / ARTIST_DAY_HOURS)),
          cost: costs.perHour != null ? Math.round(sampleQty * (gain.cost ?? 0) + (gain.orderCost ?? 0)) : null,
        }
      : null;
  // One picker for every step: the service's own kind (every second / piece) and setup steps (once per order).
  const pickable = tasks.filter((x) => (x.basis === "order" || x.basis === basisFor(form.unit)) && !form.workSteps.some((w) => w.taskId === x.id));
  const needle = pickQuery.trim().toLowerCase();
  const available = picker ? pickable.filter((x) => (pickPart === "all" || x.part === pickPart) && (!needle || x.name.toLowerCase().includes(needle))) : [];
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
      // Show the first problem: it may be far up the page.
      requestAnimationFrame(() => {
        const bad = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        shake(bad ?? null);
        bad?.scrollIntoView({ block: "center", behavior: "smooth" });
        bad?.focus({ preventScroll: true });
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
        if (now !== JSON.stringify(examplesPayload(first.examples)) && typeof key === "string") {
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

  // Typing PKR fills USD (+ abroad %), unless the Owner typed USD himself on this page.
  const pkrPatch = (field: keyof MoneyDraft, value: string, f: ServiceForm) => {
    const after = toUsd(parseMoney(value), costs);
    return {
      pkr: { ...f.pkr, [field]: value },
      ...(!ownUsd[field] && after != null ? { usd: { ...f.usd, [field]: String(after) } } : {}),
    };
  };
  const changePkr = (field: keyof MoneyDraft, value: string) => set(pkrPatch(field, value, form));

  // The order fee (Setup row) shows when the service has one, has once-per-order steps, or the Owner adds one.
  const [feeOn, setFeeOn] = useState(() => first.pkr.order.trim() !== "" || first.usd.order.trim() !== "");
  const showSetup = feeOn || gain.fixedOrderHours > 0;
  const removeFee = () => {
    setFeeOn(false);
    setOwnUsd((o) => ({ ...o, order: false, orderMin: false }));
    set({ pkr: { ...form.pkr, order: "", orderMin: "" }, usd: { ...form.usd, order: "", orderMin: "" } });
  };

  // Quick fill: Price at the typed profit, Minimum at the studio minimum, for the unit and the setup.
  const quickPct = parseMoney(quick);
  const canFill = quickPct != null && quickPct > 0 && quickPct < 100 && (gain.cost != null || gain.orderCost != null);
  function fillPrices() {
    if (!canFill || quickPct == null) return;
    let next = form;
    const put = (field: keyof MoneyDraft, cost: number | null, pct: number) => {
      const want = cost != null ? suggestPrice(cost, pct) : null;
      if (want != null) next = { ...next, ...pkrPatch(field, String(want), next) };
    };
    put("price", gain.cost, quickPct);
    put("min", gain.cost, lowest);
    if (showSetup) {
      put("order", gain.orderCost, quickPct);
      put("orderMin", gain.orderCost, lowest);
    }
    set({ pkr: next.pkr, usd: next.usd });
  }

  // Profit as a pill: green at or above the studio minimum, red below it.
  const pctOf = (price: number | null, cost: number | null) => (price == null || cost == null || cost <= 0 ? null : profitPct(price, cost));
  const pill = (pct: number | null) =>
    pct == null ? null : (
      <span
        className={`inline-flex self-start rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums ${pct >= lowest ? "bg-ok-soft text-ok" : "bg-danger/10 text-danger"}`}
      >
        {p.profitPct.replace("{pct}", String(pct))}
      </span>
    );
  const pcts = {
    price: pctOf(parseMoney(form.pkr.price), gain.cost),
    min: pctOf(parseMoney(form.pkr.min), gain.cost),
    order: showSetup ? pctOf(parseMoney(form.pkr.order), gain.orderCost) : null,
    orderMin: showSetup ? pctOf(parseMoney(form.pkr.orderMin), gain.orderCost) : null,
  };
  const priceLow = [pcts.price, pcts.order].some((x) => x != null && x < lowest);
  const priceOk = !priceLow && [pcts.price, pcts.order].some((x) => x != null);
  const minLow = [pcts.min, pcts.orderMin].some((x) => x != null && x < lowest);

  // One price cell: the PKR box, the USD it becomes (small, grey) and the profit pill.
  const cell = (field: keyof MoneyDraft, label: string, invalid: boolean) => {
    const dollars = parseMoney(form.usd[field]);
    const own = usdWant[field] != null && form.usd[field].trim() !== "" && dollars !== usdWant[field];
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <label className="relative block">
          <span className="sr-only">{`PKR ${label}`}</span>
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">Rs</span>
          <input
            inputMode="decimal"
            autoComplete="off"
            className="field w-full !rounded-xl !bg-card !pl-9 tabular-nums"
            value={form.pkr[field]}
            aria-invalid={invalid}
            onChange={(e) => changePkr(field, e.target.value)}
          />
        </label>
        <span className={`text-xs tabular-nums ${own ? "text-warn-text" : "text-muted"}`} title={own ? t.rates.ownUsd : undefined}>
          {dollars != null ? usd(dollars) : " "}
        </span>
        {pill(pcts[field])}
      </div>
    );
  };
  const usdBox = (field: keyof MoneyDraft, label: string, invalid: boolean) => (
    <label className="relative block min-w-0">
      <span className="sr-only">{`USD ${label}`}</span>
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">$</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        className="field w-full !rounded-xl !bg-card !pl-8 tabular-nums"
        value={form.usd[field]}
        aria-invalid={invalid}
        onChange={(e) => {
          setOwnUsd((o) => ({ ...o, [field]: true }));
          set({ usd: { ...form.usd, [field]: e.target.value } });
        }}
      />
    </label>
  );

  const fieldError = (key: keyof typeof p.errors) => (shown[key as keyof typeof shown] ? <p className="text-sm font-bold text-accent">{p.errors[key]}</p> : null);
  // One example per level (Simple, Medium, Hard): kept under "overall"; an older Part example still counts.
  const written = (["simple", "medium", "hard"] as const).filter((l) => (form.examples.overall[l] || form.examples.character[l] || form.examples.background[l]).trim()).length;

  // A folded row in the last card: title, a chip, and a chevron that turns when open.
  const foldRow = (title: string, chip: ReactNode, open: boolean, toggle: () => void, body: ReactNode) => (
    <div className="border-t border-line/60 first:border-t-0">
      <button type="button" aria-expanded={open} className="flex min-h-14 w-full items-center gap-3 text-left" onClick={toggle}>
        <span className="min-w-0 flex-1 font-semibold">{title}</span>
        {chip}
        <ChevronRight aria-hidden className={`size-4 flex-none text-muted transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open ? <div className="enter flex flex-col gap-3 pb-4">{body}</div> : null}
    </div>
  );

  return (
    <form
      ref={ref}
      className="enter flex flex-col gap-5"
      aria-labelledby="service-page-title"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <header className="flex flex-col gap-1">
        <button type="button" className="inline-flex min-h-9 items-center gap-1.5 self-start text-sm font-semibold text-accent" onClick={onClose}>
          <ArrowLeft aria-hidden className="size-4" />
          {g.back}
        </button>
        <span className="text-sm text-muted">{form.key ? g.label : g.newLabel}</span>
        <h2 id="service-page-title" className="text-2xl">{start.name.trim() || (form.key ? p.editTitle : p.addTitle)}</h2>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {/* Basics: names, the client line, and how it is sold. */}
          <Card
            title={g.basics}
            action={
              <SlideGroup kind="pill" active={form.unit} className="inline-flex rounded-[10px] bg-line/50 p-[3px]" aria-label={p.sold}>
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
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-sm text-muted">{p.name}</span>
                <input className="field !rounded-xl !bg-card" value={form.name} maxLength={60} aria-invalid={Boolean(shown.name)} onChange={(e) => set({ name: e.target.value })} />
              </label>
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-sm text-muted">
                  {p.nameUr} · {p.nameUrOptional}
                </span>
                <input className="field !rounded-xl !bg-card" value={form.nameUr} maxLength={60} placeholder={form.name} onChange={(e) => set({ nameUr: e.target.value })} />
              </label>
            </div>
            {fieldError("name")}
            <label className="flex flex-col gap-1.5">
              <span className="text-sm text-muted">{p.hint}</span>
              <input className="field !rounded-xl !bg-card" value={form.hint} maxLength={120} placeholder={p.hintPh} onChange={(e) => set({ hint: e.target.value })} />
            </label>
          </Card>

          {/* Work steps from the Tasks library; the list scrolls inside the card when it is long. */}
          <Card
            title={g.stepsTitle.replace("{n}", String(form.workSteps.length))}
            action={
              form.workSteps.length < 30 ? (
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-accent"
                  aria-expanded={picker}
                  onClick={() => {
                    setPicker(!picker);
                    setPickQuery("");
                    setPickPart("all");
                  }}
                >
                  <Plus aria-hidden className="size-4" />
                  {p.addStepBtn}
                </button>
              ) : null
            }
          >
            {picker ? (
              <div className="enter flex flex-col gap-2 rounded-xl border border-line p-2.5">
                <div className="flex items-center gap-2">
                  <label className="relative min-w-0 flex-1">
                    <span className="sr-only">{p.searchSteps}</span>
                    <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                    <input autoFocus className="field w-full !pl-9" value={pickQuery} placeholder={p.searchSteps} onChange={(e) => setPickQuery(e.target.value)} />
                  </label>
                  <button type="button" className="btn-icon text-muted" aria-label={p.close} onClick={() => setPicker(false)}>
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
                          setPicker(false);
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
            {form.workSteps.length > 0 ? (
              <ul className="thin-scroll -mx-1 flex max-h-[26rem] flex-col overflow-y-auto overscroll-contain px-1">
                {form.workSteps.map((ws, i) => {
                  const task = ws.taskId ? tasks.find((x) => x.id === ws.taskId) : undefined;
                  const once = ws.per === "order";
                  return (
                    <li key={ws.taskId ?? `${ws.name}-${i}`} className="border-b border-line/60 last:border-b-0">
                      <SwipeRow label={p.swipeRemove} onRemove={() => removeWork(i)}>
                        <div className="flex min-h-14 items-center gap-3 py-2">
                          <span className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="font-semibold">{ws.name}</span>
                            <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                              {task ? <span className="rounded-full bg-soft px-2 py-0.5 text-accent">{t.tasks.parts[task.part]}</span> : null}
                              <span>{once ? g.setupOnce : g.every[form.unit]}</span>
                            </span>
                          </span>
                          <span className="flex-none text-sm font-semibold whitespace-nowrap tabular-nums">{`${ws.hours} ${once ? "h" : g.hoursEach[form.unit]}`}</span>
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
            {form.workSteps.length > 0 ? <span className="-mt-2 text-xs text-muted md:hidden">{p.swipeHint}</span> : null}
            {fieldError("workStep")}
          </Card>

          {/* Price: Quick fill in the header, then Price and Minimum per unit and for the setup. */}
          <Card
            title={p.prices}
            action={
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{g.quickFill}</span>
                <label className="relative">
                  <span className="sr-only">{g.quickProfit}</span>
                  <input
                    inputMode="decimal"
                    className="field w-20 !rounded-xl !bg-card !pr-7 text-right tabular-nums"
                    value={quick}
                    onChange={(e) => setQuick(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        fillPrices();
                      }
                    }}
                  />
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-muted">%</span>
                </label>
                <button type="button" className="btn btn-compact !rounded-[14px]" disabled={!canFill} onClick={fillPrices} title={g.quickHint.replace("{pct}", String(lowest))}>
                  {g.fillPrices}
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-[4.75rem_minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-2 sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-x-3 gap-y-2">
              <span />
              <span className="text-xs text-muted">{p.price}</span>
              <span className="text-xs text-muted">{p.min}</span>
              <b className="pt-2.5 text-sm leading-tight">{g.priceRow[form.unit]}</b>
              {cell("price", p.price, Boolean(shown.pkr))}
              {cell("min", p.min, Boolean(shown.pkr))}
              {showSetup ? (
                <>
                  <span aria-hidden className="col-span-3 my-1 border-t border-line/60" />
                  <b className="pt-2.5 text-sm leading-tight">
                    {g.setupRow}
                    <span className="block text-xs font-normal text-muted">{g.setupRowHint}</span>
                    {gain.fixedOrderHours === 0 ? (
                      <button type="button" className="mt-1 min-h-8 text-xs font-semibold text-accent" onClick={removeFee}>
                        {g.removeFee}
                      </button>
                    ) : null}
                  </b>
                  {cell("order", p.price, Boolean(shown.order))}
                  {cell("orderMin", p.min, Boolean(shown.order))}
                </>
              ) : null}
            </div>
            {!showSetup ? (
              <button
                type="button"
                className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[14px] border border-dashed border-line text-sm font-semibold text-accent hover:bg-soft/50"
                onClick={() => setFeeOn(true)}
              >
                <Plus aria-hidden className="size-4" />
                {g.addFee}
              </button>
            ) : null}
            {fieldError("pkr")}
            {fieldError("order")}

            {/* USD follows PKR; its own boxes only when the Owner wants to change it. */}
            <div className="flex items-center justify-between gap-2.5 text-sm">
              <span className="min-w-0 flex-1 text-muted">{g.usdLine.replace("{pct}", String(costs.markup ?? 0))}</span>
              <button type="button" className="min-h-9 flex-none font-semibold text-accent" aria-expanded={showUsd} onClick={() => setUsdOpen(!showUsd)}>
                {showUsd ? p.usdHide : p.change}
              </button>
            </div>
            {showUsd ? (
              <div className="grid grid-cols-[4.75rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2 sm:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-x-3 gap-y-2">
                <b className="text-sm">USD</b>
                {usdBox("price", p.price, Boolean(shown.usd))}
                {usdBox("min", p.min, Boolean(shown.usd))}
                {showSetup ? (
                  <>
                    <b className="text-sm leading-tight">USD {g.setupRow.toLowerCase()}</b>
                    {usdBox("order", p.price, Boolean(shown.order))}
                    {usdBox("orderMin", p.min, Boolean(shown.order))}
                  </>
                ) : null}
              </div>
            ) : null}
            {usdOff ? (
              <button
                type="button"
                className="self-start text-xs font-semibold text-accent underline underline-offset-2"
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
                }}
              >
                {p.usdRefill.replace("{price}", `$${usdOff.price ?? form.usd.price}`).replace("{min}", `$${usdOff.min ?? form.usd.min}`)}
              </button>
            ) : null}
            {fieldError("usd")}
            {costs.perHour == null ? <p className="text-xs text-muted">{p.noCost}</p> : null}
          </Card>

          {/* Rare settings, folded: Difficulty examples, and packages / file types / visibility. */}
          <section className="rounded-[20px] border border-line bg-card px-4 sm:px-5">
            <div>
              <button type="button" className="flex min-h-14 w-full items-center gap-3 text-left" aria-haspopup="dialog" onClick={() => setDiffOpen(true)}>
                <span className="min-w-0 flex-1 font-semibold">{p.difficulty}</span>
                {written === 0 ? (
                  <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-warn-text">{g.noExamples}</span>
                ) : (
                  <span className="text-sm whitespace-nowrap text-muted">{g.diffWritten.replace("{n}", String(written))}</span>
                )}
                <ChevronRight aria-hidden className="size-4 flex-none text-muted" />
              </button>
            </div>
            {foldRow(g.moreRow, null, showMore, () => setMore(!showMore), (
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
            ))}
          </section>

          {onDelete ? (
            <button type="button" className="min-h-11 self-start text-sm font-semibold text-danger underline underline-offset-2" onClick={onDelete}>
              {t.rates.deleteService}
            </button>
          ) : null}
        </div>

        {/* Summary: what one unit and an order cost, the profit checks, and Save. Stays in view on a computer. */}
        <aside className="flex flex-col gap-4 rounded-[20px] border border-line bg-card p-4 sm:p-5 lg:sticky lg:top-4">
          <h3 className="text-base font-semibold">{g.summary}</h3>
          <dl className="flex flex-col gap-3 text-sm tabular-nums">
            {gain.unitHours > 0 ? (
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted">{g.oneUnit[form.unit]}</dt>
                <dd className="text-base font-semibold">
                  {gain.unitHours} h{gain.cost != null ? ` · ${rs(gain.cost)}` : ""}
                </dd>
              </div>
            ) : null}
            {showSetup && gain.orderHours > 0 ? (
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted">{g.everyOrder}</dt>
                <dd className="text-base font-semibold">
                  {gain.orderHours} h{gain.orderCost != null ? ` · ${rs(gain.orderCost)}` : ""}
                </dd>
              </div>
            ) : null}
            {sample ? (
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted">{g.sampleOrder[form.unit]}</dt>
                <dd className="font-semibold">
                  {g.sampleLine
                    .replace("{hours}", String(sample.hours))
                    .replace("{cost}", sample.cost == null ? "—" : rs(sample.cost))
                    .replace("{days}", String(sample.days))}
                </dd>
              </div>
            ) : (
              <p className="text-muted">{p.noHours}</p>
            )}
          </dl>
          {sample && gain.bufferPct > 0 ? <p className="-mt-1 text-xs text-muted">{g.revisionsNote.replace("{pct}", String(gain.bufferPct))}</p> : null}

          {priceOk || priceLow || minLow ? (
            <div className="flex flex-col gap-2 border-t border-line/60 pt-4 text-sm">
              {priceOk ? (
                <p className="flex items-start gap-2 text-ok">
                  <Check aria-hidden className="mt-0.5 size-4 flex-none" />
                  {g.checkOk.replace("{pct}", String(lowest))}
                </p>
              ) : null}
              {priceLow ? (
                <p className="flex items-start gap-2 text-danger">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
                  {g.checkPriceLow.replace("{pct}", String(lowest))}
                </p>
              ) : null}
              {minLow ? (
                <p className="flex items-start gap-2 text-danger">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
                  {g.checkMinLow.replace("{pct}", String(lowest))}
                </p>
              ) : null}
            </div>
          ) : null}

          <div role="status" className="empty:hidden">
            {undo ? (
              <p className="flex items-center gap-3 rounded-xl bg-text px-3.5 py-2 text-sm text-card">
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
            {failed ? <p className="rounded-xl bg-soft p-3 text-sm font-semibold">{p.errors[failed]}</p> : null}
          </div>

          <div className="flex flex-col gap-3 border-t border-line/60 pt-4">
            {dirty ? (
              <span className="inline-flex items-center gap-2 text-sm text-muted">
                <span aria-hidden className="size-2 rounded-full bg-btn" />
                {g.unsaved}
              </span>
            ) : null}
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" className="btn-ghost !rounded-[14px]" onClick={onClose}>
                {p.cancel}
              </button>
              <button type="submit" className="btn !rounded-[14px]" disabled={busy} aria-busy={busy}>
                {p.save}
              </button>
            </div>
          </div>
        </aside>
      </div>
      {diffOpen ? (
        <DifficultyPanel
          examples={form.examples}
          costs={costs}
          serviceKey={form.key ?? null}
          serviceName={form.name.trim() || start.name}
          onClose={() => setDiffOpen(false)}
          onSaved={(examples, stored) => {
            set({ examples });
            // Saved straight away: the page's own Save has nothing left to do for them.
            if (stored) setFirst((f) => ({ ...f, examples }));
          }}
        />
      ) : null}
    </form>
  );
}
