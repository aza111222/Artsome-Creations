"use client";

import { CircleHelp, MoreHorizontal, Plus, Search, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useLanguage } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import type { Currency } from "@/lib/order";
import {
  badFields,
  parseMoney,
  changedRates,
  checkDraft,
  isBlank,
  isChanged,
  rateError,
  toDrafts,
  type RateDraft,
  type RateDrafts,
  type RateRow,
} from "@/lib/rates";
import {
  emptyForm,
  formFrom,
  toUsd,
  type Costs,
  type ServiceForm,
} from "@/lib/service-form";
import { profitLevel, profitPct } from "@/lib/profit";
import { feesFromRow, orderCost, orderPrice, orderQty, planTarget, sameFee, unitFromOrder, type Fee, type Fees, type TargetInput } from "@/lib/order-price";
import { refreshServices } from "@/lib/services";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/tasks";
import { PricingSettings } from "./pricing-settings";
import { ServicePanel } from "./service-panel";
import { UsdUpdatePanel, type UsdChange } from "./usd-update-panel";
import { SetTargetDialog } from "./set-target-dialog";
import { TestOrderPanel } from "./test-order-panel";
import { openDialog,
  closeDialog,
  Collapse,
  onDialogCancel,
  ReelText,
  rollNumbers,
  SlotText,
  toast,
} from "@/lib/motion";

type Message = { error: keyof Dictionary["rates"]["errors"] } | null;
type Deleting = {
  row: RateRow;
  state: "checking" | "free" | "blocked";
  leads: number;
  projects: number;
};
type Field = keyof RateDraft;

/** Table columns (computer): Service | Price | Minimum | Cost | Profit | Package | menu. */
const COLS = "grid-cols-[minmax(0,1.5fr)_9.5rem_9.5rem_5.5rem_9rem_minmax(0,1fr)_2.75rem]";
const COLS_MD = "md:grid-cols-[minmax(0,1.5fr)_9.5rem_9.5rem_5.5rem_9rem_minmax(0,1fr)_2.75rem]";

/** How prices change when the list switches: "count" (digit by digit) or "reels" (slot machine). */
const ROLL_STYLE = "count" as "count" | "reels";
const Roller = ROLL_STYLE === "reels" ? ReelText : SlotText;

export function RatesTab({
  rows,
  costs,
  tasks,
  intro = false,
  onIntroDone,
  openKey = null,
  onEditing,
  onOpened,
}: {
  rows: RateRow[];
  costs: Costs;
  tasks: Task[];
  /** Open this service's panel (picked from the Tasks tab). */
  openKey?: string | null;
  /** Tells the page when the full-page service editor opens or closes (to hide the page header). */
  onEditing?: (on: boolean) => void;
  onOpened?: () => void;
  /** Count the numbers up from 0 (the page just opened). */
  intro?: boolean;
  onIntroDone?: () => void;
}) {
  // The list is the Pakistan (PKR) list. USD follows it (+ abroad %) and shows small inside each field.
  const view: Currency = "PKR";
  // Roll 1 is the opening count (from 0).
  const roll = intro ? 1 : 0;
  const [spin, setSpin] = useState(intro);
  // Colours fade in together with the numbers rolling (not after): one wave, same order.
  const [painted, setPainted] = useState(false);
  const { t } = useLanguage();
  const r = t.rates;
  const router = useRouter();
  const [drafts, setDrafts] = useState<RateDrafts>(() => toDrafts(rows ?? []));
  // Order fees (paid once per order) per service: they move with "Set all to target" and "Update USD prices".
  const [fees, setFees] = useState<Record<string, Fees>>(() => Object.fromEntries((rows ?? []).map((row) => [row.key, feesFromRow(row)])));
  const feeNow = (row: RateRow, cur: "PKR" | "USD"): Fee => (cur === "PKR" ? fees[row.key]?.pkr : fees[row.key]?.usd) ?? { price: 0, min: 0 };
  const feeChanged = (row: RateRow) => {
    const was = feesFromRow(row);
    const now = fees[row.key] ?? was;
    return !sameFee(now.pkr, was.pkr) || !sameFee(now.usd, was.usd);
  };
  const [message, setMessage] = useState<Message>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // Errors show after the first save try, or when a field is left.
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const changed = rows.filter(
    (row) =>
      isChanged(row, drafts.USD[row.key], "USD") ||
      isChanged(row, drafts.PKR[row.key], "PKR") ||
      feeChanged(row),
  );
  const missing = rows.filter(
    (row) =>
      row.key !== "other" &&
      row.active !== false &&
      isBlank(drafts.PKR[row.key]),
  );
  const [panel, setPanel] = useState<ServiceForm | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "second" | "each" | "minute" | "hidden">("all");
  useEffect(() => onEditing?.(panel != null), [panel != null]); // eslint-disable-line react-hooks/exhaustive-deps
  // The "Services" menu item clicked while a service is open: back to the list.
  useEffect(() => {
    const home = () => setPanel(null);
    window.addEventListener("settings:services-home", home);
    return () => window.removeEventListener("settings:services-home", home);
  }, []);
  const [target, setTarget] = useState<{ onlyRaise: boolean; setMinimum: boolean; setPrice: boolean } | null>(null);
  useEffect(() => {
    if (!openKey) return;
    const row = rows.find((x) => x.key === openKey);
    if (row) setPanel(formFrom(row, tasks));
    onOpened?.();
  }, [openKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const nameOf = (row: RateRow) =>
    row.label ??
    t.brief.services[row.key as keyof Dictionary["brief"]["services"]]?.name ??
    row.key;
  // Search and filter chips: only chips that have services show (Hidden when one is hidden).
  const word = query.trim().toLowerCase();
  const byFilter = (row: RateRow, f: typeof filter) => (f === "all" ? true : f === "hidden" ? row.active === false : row.unit === f);
  const matchesWord = (row: RateRow) => !word || [nameOf(row), row.nameUr ?? "", row.key].some((x) => x.toLowerCase().includes(word));
  const searched = rows.filter(matchesWord);
  const filters = (["all", "second", "each", "minute", "hidden"] as const)
    .map((key) => ({
      key,
      count: searched.filter((row) => byFilter(row, key)).length,
      label: key === "all" ? t.tasks.all : key === "hidden" ? r.hiddenChip : r.panel.units[key].charAt(0).toUpperCase() + r.panel.units[key].slice(1),
      present: rows.some((row) => byFilter(row, key)),
    }))
    .filter((f) => f.present);
  const shownRows = searched.filter((row) => byFilter(row, filter));
  // Saved elsewhere (panel, hide, delete): reload the page data and every service list.
  function reloadAll(text: string) {
    setMessage(null);
    toast(text);
    refreshServices();
    startRefresh(() => router.refresh());
  }

  async function setActive(row: RateRow, active: boolean) {
    const { error } = await createClient().rpc("set_service_active", {
      p_key: row.key,
      p_active: active,
    });
    if (error) setMessage({ error: rateError(error) });
    else reloadAll(active ? r.del.shown : r.del.hidden);
  }

  async function askDelete(row: RateRow) {
    setPanel(null);
    setDeleting({ row, state: "checking", leads: 0, projects: 0 });
    openDialog(confirm.current);
    const { data, error } = await createClient().rpc("service_usage", {
      p_key: row.key,
    });
    if (error) {
      confirm.current?.close();
      return setMessage({ error: rateError(error) });
    }
    const used = data as { leads: number; projects: number };
    const n = Number(used.leads) + Number(used.projects);
    setDeleting({
      row,
      state: n > 0 ? "blocked" : "free",
      leads: Number(used.leads),
      projects: Number(used.projects),
    });
  }

  async function doDelete(row: RateRow) {
    const { error } = await createClient().rpc("delete_service", {
      p_key: row.key,
    });
    confirm.current?.close();
    if (error) {
      // Someone started an order in between: show the blocked box again.
      if (error.message?.includes("service_in_use")) return void askDelete(row);
      return setMessage({ error: rateError(error) });
    }
    reloadAll(r.del.deleted);
  }
  const busy = saving || refreshing;

  // USD list from the PKR list: + the abroad %, at the dollar rate. Fills the boxes; the Owner still checks and saves.
  const canFill = costs.usdRate != null && costs.markup != null;
  const rolling = useRef<ReturnType<typeof rollNumbers>>(undefined);
  function fillUsd(only?: string[]) {
    // Targets for every row that has PKR prices; the numbers then roll from the old USD to the new one.
    const keys: string[] = [];
    const from: number[] = [];
    const to: number[] = [];
    // The USD order fee follows the PKR order fee the same way.
    const feeUsd: Record<string, Fee> = {};
    for (const row of rows) {
      if (only && !only.includes(row.key)) continue;
      const pf = fees[row.key]?.pkr;
      const fp = pf ? toUsd(pf.price, costs) : null;
      const fm = pf ? toUsd(pf.min, costs) : null;
      if (pf && fees[row.key]?.usd && fp != null && fm != null) feeUsd[row.key] = { price: fp, min: fm };
      const price = toUsd(parseMoney(drafts.PKR[row.key].low), costs);
      const min = toUsd(parseMoney(drafts.PKR[row.key].min), costs);
      if (price == null || min == null) continue;
      keys.push(row.key);
      from.push(
        parseMoney(drafts.USD[row.key].low) ?? 0,
        parseMoney(drafts.USD[row.key].min) ?? 0,
      );
      to.push(price, min);
    }
    setMessage(null);
    const nFee = Object.keys(feeUsd).length;
    toast(
      keys.length > 0 || nFee > 0
        ? r.fill.done.replace("{n}", String(Math.max(keys.length, nFee)))
        : r.fill.none,
    );
    if (nFee > 0) setFees((all) => ({ ...all, ...Object.fromEntries(Object.entries(feeUsd).map(([k, f]) => [k, { ...all[k], usd: f }])) }));
    if (keys.length === 0) return;
    setSpin(false);
    setChecked(new Set(rows.map((row) => row.key)));
    rolling.current?.kill();
    rolling.current = rollNumbers(from, to, (values) =>
      setDrafts((all) => {
        const usd = { ...all.USD };
        keys.forEach(
          (key, i) =>
            (usd[key] = {
              low: String(values[i * 2]),
              min: String(values[i * 2 + 1]),
            }),
        );
        return { ...all, USD: usd };
      }),
    );
  }

  // The list shows one standard order (10 sec, or 1 item): its cost is the units' hours plus the once-per-order hours, with revision time.
  const costOf = (row: RateRow) => orderCost(row, costs.perHour, costs.revisionPct ?? 10);
  // Order price and minimum from the per-unit numbers in the draft, plus the order fee (paid once).
  const orderOf = (row: RateRow, field: Field): number | null => {
    const unit = parseMoney(drafts.PKR[row.key]?.[field] ?? "");
    return unit == null ? null : orderPrice(unit, feeNow(row, "PKR")[field === "low" ? "price" : "min"], orderQty(row.unit));
  };
  // Profit (% of the price) at the order price and at the order minimum typed in the list.
  function profitOf(row: RateRow) {
    const cost = costOf(row);
    const price = orderOf(row, "low");
    const min = orderOf(row, "min");
    if (cost == null || price == null || min == null) return null;
    return { cost, price: profitPct(price, cost), min: profitPct(min, cost) };
  }
  // USD that no longer matches PKR + abroad %: shown in the note above the list, one tap fills it again.
  const staleUsd = rows.filter((row) => {
    const pkr = drafts.PKR[row.key];
    const f = fees[row.key];
    if (f?.pkr && f.usd) {
      const wp = toUsd(f.pkr.price, costs);
      const wm = toUsd(f.pkr.min, costs);
      if ((wp != null && wp !== f.usd.price) || (wm != null && wm !== f.usd.min)) return true;
    }
    return (["low", "min"] as const).some((f) => {
      const want = toUsd(parseMoney(pkr[f]), costs);
      return want != null && parseMoney(drafts.USD[row.key][f]) !== want;
    });
  });
  // The "Update USD prices" panel: what each stale service would become (standard order, fee included, like the list).
  const [usdOpen, setUsdOpen] = useState(false);
  function openUsd() {
    if (!canFill) return toast(r.fill.notSet);
    setUsdOpen(true);
  }
  const usdChanges: UsdChange[] = staleUsd.flatMap((row) => {
    const pkr = drafts.PKR[row.key];
    const f = fees[row.key];
    const q = orderQty(row.unit);
    const wantFee = { price: (f?.pkr && toUsd(f.pkr.price, costs)) ?? f?.usd?.price ?? 0, min: (f?.pkr && toUsd(f.pkr.min, costs)) ?? f?.usd?.min ?? 0 };
    const nowFee = f?.usd ?? { price: 0, min: 0 };
    const wl = toUsd(parseMoney(pkr.low), costs);
    const wm = toUsd(parseMoney(pkr.min), costs);
    if (wl == null || wm == null) return [];
    const nowL = parseMoney(drafts.USD[row.key].low) ?? 0;
    const nowM = parseMoney(drafts.USD[row.key].min) ?? 0;
    return [
      {
        key: row.key,
        name: nameOf(row),
        price: { from: orderPrice(nowL, nowFee.price, q), to: orderPrice(wl, wantFee.price, q) },
        min: { from: orderPrice(nowM, nowFee.min, q), to: orderPrice(wm, wantFee.min, q) },
      },
    ];
  });
  // USD follows PKR (+ abroad %) while it matches that rule; a USD typed by hand in the panel stays as it is.
  function edit(key: string, field: Field, value: string) {
    rolling.current?.kill();
    setSpin(false);
    const before = toUsd(parseMoney(drafts.PKR[key][field]), costs);
    const own = parseMoney(drafts.USD[key][field]) !== before && drafts.USD[key][field].trim() !== "";
    const usd = !own ? toUsd(parseMoney(value), costs) : null;
    setDrafts((all) => ({
      ...all,
      PKR: { ...all.PKR, [key]: { ...all.PKR[key], [field]: value } },
      ...(usd != null ? { USD: { ...all.USD, [key]: { ...all.USD[key], [field]: String(usd) } } } : {}),
    }));
    setMessage(null);
  }

  // "Set all to target": plan the new prices; Apply only fills the list boxes, Save keeps them.
  function targetPlan(opts: { onlyRaise: boolean; setMinimum: boolean; setPrice: boolean }) {
    const inputs: TargetInput[] = rows.map((row) => ({
      key: row.key,
      unit: row.unit,
      low: parseMoney(drafts.PKR[row.key].low),
      min: parseMoney(drafts.PKR[row.key].min),
      fee: feeNow(row, "PKR"),
      cost: costOf(row),
    }));
    return planTarget(inputs, { target: costs.targetProfit ?? 0, lowest: costs.lowestProfit ?? 15, ...opts });
  }
  function openTarget() {
    if (costs.perHour == null || costs.targetProfit == null) return toast(r.setTarget.needSetup);
    setTarget({ onlyRaise: true, setMinimum: false, setPrice: true });
  }
  function applyTarget() {
    if (!target) return;
    const plan = targetPlan(target);
    rolling.current?.kill();
    setSpin(false);
    setDrafts((all) => {
      const pkr = { ...all.PKR };
      for (const c of plan.changes) pkr[c.key] = { low: String(c.unitLow), min: String(c.unitMin) };
      return { ...all, PKR: pkr };
    });
    // The order fee comes down together with the price; the USD fee waits for "Update USD prices".
    setFees((all) => {
      const next = { ...all };
      for (const c of plan.changes) if (c.fee && next[c.key]?.pkr) next[c.key] = { ...next[c.key], pkr: { ...c.fee.to } };
      return next;
    });
    setChecked(new Set(rows.map((row) => row.key)));
    setMessage(null);
    toast(r.setTarget.done.replace("{n}", String(plan.changes.length)));
    setTarget(null);
  }

  async function save() {
    if (busy) return;
    const send = changedRates(rows, drafts);
    if (!send) {
      setChecked(new Set(rows.map((row) => row.key)));
      setMessage({ error: "invalid_rate" });
      return;
    }
    const feeSend = rows
      .filter(feeChanged)
      .map((row) => ({ key: row.key, pkr: fees[row.key]?.pkr ?? null, usd: fees[row.key]?.usd ?? null }));
    if (send.length === 0 && feeSend.length === 0) return;
    setSaving(true);
    setMessage(null);
    try {
      const db = createClient();
      let { error } = send.length > 0 ? await db.rpc("save_service_rates", { p_rates: send }) : { error: null };
      if (!error && feeSend.length > 0) ({ error } = await db.rpc("save_order_fees", { p: feeSend }));
      if (error) setMessage({ error: rateError(error) });
      else toast(r.saved);
      if (!error) startRefresh(() => router.refresh());
    } catch {
      setMessage({ error: "unknown" });
    }
    setSaving(false);
  }

  // The counts end at different times; the overlay goes only when every price has landed.
  // Counted per field (a field can report twice in dev), so the overlay never leaves early.
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setPainted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const landing = useRef({ id: 0, done: new Set<string>() });
  function landed(id: number, field: string) {
    if (landing.current.id !== id) landing.current = { id, done: new Set() };
    landing.current.done.add(field);
    if (landing.current.done.size >= rows.length * 2) {
      setSpin(false);
      onIntroDone?.();
    }
  }

  // What a box shows: the order price made from the per-unit price in the draft. Text that is not a number yet is shown as typed.
  const shownOf = (row: RateRow, field: Field) => {
    const raw = drafts.PKR[row.key][field];
    const order = orderOf(row, field);
    return order == null ? raw : String(order);
  };
  // Text being typed in a box (the order price); the draft keeps the per-unit price underneath.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const focusAt = useRef("");
  function type(row: RateRow, field: Field, id: string, value: string) {
    setTyped((all) => ({ ...all, [id]: value }));
    const order = parseMoney(value);
    const unit = order == null ? null : unitFromOrder(order, feeNow(row, "PKR")[field === "low" ? "price" : "min"], orderQty(row.unit));
    // "-" is never a valid number: an order price below the fee is flagged like any other wrong number.
    edit(row.key, field, unit != null ? String(unit) : order != null ? "-" : value);
  }
  function leave(row: RateRow, field: Field, id: string) {
    const was = typed[id];
    setTyped((all) => {
      const next = { ...all };
      delete next[id];
      return next;
    });
    setChecked((all) => new Set(all).add(row.key));
    // Typing an order price moves the price per unit under it: say so, so it is never a surprise.
    const fee = feeNow(row, "PKR").price;
    const unit = parseMoney(drafts.PKR[row.key].low);
    if (field === "low" && was !== undefined && was !== focusAt.current && unit != null && (fee > 0 || orderQty(row.unit) > 1)) {
      toast(r.unitNow[row.unit].replace("{price}", `Rs ${unit.toLocaleString("en-US")}`));
    }
  }

  function input(row: RateRow, field: Field, label: string, invalid: boolean) {
    const id = `${view}-${row.key}-${field}`;
    const spinning = spin;
    const value = typed[id] ?? shownOf(row, field);
    // The USD order price sits small and grey inside the field, on the right.
    const usdUnit = parseMoney(drafts.USD[row.key][field]);
    const usdText = usdUnit == null ? "" : String(orderPrice(usdUnit, feeNow(row, "USD")[field === "low" ? "price" : "min"], orderQty(row.unit)));
    // Numbers and colours share one schedule: the whole list is spread over 1 s, so each row starts 1 s ÷ rows later.
    const startAt = rows.findIndex((x) => x.key === row.key) / Math.max(1, rows.length);
    return (
      <label htmlFor={id} className="flex flex-col gap-1">
        <span className="text-sm text-muted md:sr-only">{label}</span>
        <span className="relative">
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 z-[1] flex items-center text-muted">
            Rs
          </span>
          {spinning ? (
            // Only the number counts; the Rs sign just switches.
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-[37px] flex translate-y-px items-center text-base">
              <Roller
                key={roll}
                from={value.trim() ? "0" : ""}
                to={value}
                delay={startAt + (field === "min" ? 0.02 : 0)}
                wave={0}
                onDone={() => landed(roll, id)}
              />
            </span>
          ) : null}
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            className={`field w-full !pl-9 !pr-3 tabular-nums md:!pr-14 ${isBlank(drafts.PKR[row.key]) ? "blank-warn" : "!bg-card"} ${painted ? "colour-now" : ""} ${spinning ? "!text-transparent" : ""}`}
            style={{ "--delay": `${startAt}s` } as React.CSSProperties}
            value={value}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${row.key}-error` : undefined}
            onChange={(event) => type(row, field, id, event.target.value)}
            onFocus={() => {
              focusAt.current = shownOf(row, field);
              setSpin(false);
              onIntroDone?.();
            }}
            onBlur={() => leave(row, field, id)}
          />
          {usdText ? (
            <span aria-label={`USD ${usdText}`} className="pointer-events-none absolute inset-y-2.5 right-3 hidden items-center border-l border-line pl-2.5 text-xs text-muted tabular-nums md:flex">
              ${usdText}
            </span>
          ) : null}
        </span>
        {usdText ? <span className="text-xs text-muted tabular-nums md:hidden">${usdText}</span> : null}
      </label>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-24">
      {/* The edit page takes the list's place; the list stays mounted so unsaved prices survive. */}
      <div className={panel ? "hidden" : "contents"}>
      <Collapse show={message !== null} gap={16}>
        <p role="alert" className="rounded-[10px] bg-soft p-3.5">
          {message ? r.errors[message.error] : null}
        </p>
      </Collapse>

      <PricingSettings
        costs={costs}
        intro={intro}
        onSaved={() => reloadAll(r.cost.saved)}
        staleUsd={staleUsd.length}
        busy={busy}
        onFillUsd={openUsd}
        onSetTarget={openTarget}
      />

      {usdOpen ? (
        <UsdUpdatePanel
          changes={usdChanges}
          onUpdate={(key) => fillUsd([key])}
          onUpdateAll={(keys) => fillUsd(keys)}
          onClose={() => setUsdOpen(false)}
        />
      ) : null}

      {/* Search, filters and the main buttons, right above the list they work on (same look as the Tasks tab). */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="md:hidden">
          <ListHelp markup={costs.markup ?? 0} />
        </span>
        <label className="relative min-w-0 max-w-xs flex-1">
          <span className="sr-only">{r.search}</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input className="field w-full !pl-9" value={query} placeholder={r.searchPh} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div role="group" aria-label={r.filter} className="flex flex-wrap gap-2">
          {filters.map((f) => {
            const on = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f.key)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${on ? "bg-text text-card" : "bg-inset text-muted hover:text-text"}`}
              >
                {f.label}
                <span className="font-normal tabular-nums opacity-70">{f.count}</span>
              </button>
            );
          })}
        </div>
        <span className="flex-1" />
        <button type="button" className="btn-ghost btn-compact" onClick={() => setTesting(true)}>
          {r.testOrder}
        </button>
        <button type="button" className="btn btn-compact" onClick={() => setPanel(emptyForm())}>
          <Plus aria-hidden className="size-4" />
          {r.addService}
        </button>
      </div>

      <div className="rounded-[14px] border border-line bg-card">
        <div className={`hidden gap-3 border-b border-line px-4 py-3 text-sm text-muted md:grid ${COLS}`}>
          <span>{r.service}</span>
          <span>{r.from}</span>
          <span>{r.min}</span>
          <span>{r.colCost}</span>
          <span>{r.colProfit}</span>
          <span>{r.package}</span>
          <ListHelp markup={costs.markup ?? 0} />
        </div>
        <ul ref={list}>
          {shownRows.map((row) => {
            const draft = drafts[view][row.key];
            const problem = checked.has(row.key) ? checkDraft(draft, view) : null;
            const bad = problem ? badFields(draft, view) : [];
            const name = nameOf(row);
            const off = row.active === false;
            const gain = profitOf(row);
            const level = gain ? profitLevel(gain.price) : null;
            const chip = level === "good" ? "bg-ok-soft text-ok" : level === "mid" ? "bg-warn-soft text-warn-text" : "bg-danger/10 text-danger";
            // USD typed by hand (not PKR + abroad %): the whole row turns light grey.
            const ownRow = (["low", "min"] as const).some((f) => {
              const want = toUsd(parseMoney(drafts.PKR[row.key][f]), costs);
              return want != null && drafts.USD[row.key][f].trim() !== "" && parseMoney(drafts.USD[row.key][f]) !== want;
            });
            return (
              <li
                title={ownRow ? r.ownUsd : undefined}
                key={row.key}
                className={`grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-3 border-t border-line px-4 py-3 first:border-t-0 md:items-center ${COLS_MD} ${isChanged(row, draft, view) ? "bg-soft/40" : ownRow ? "bg-inset" : ""}`}
              >
                <div className={`col-span-2 min-w-0 md:col-span-1 ${off ? "opacity-60" : ""}`}>
                  <button type="button" className="text-left font-bold hover:text-accent hover:underline" onClick={() => setPanel(formFrom(row, tasks))}>
                    {name}
                  </button>
                  {off ? (
                    <span className="ml-2 rounded-full bg-line/60 px-2 py-0.5 text-xs font-semibold text-muted">{r.hiddenChip}</span>
                  ) : null}
                  <p className="mt-1">
                    <span className="inline-block rounded-full bg-line/50 px-2.5 py-0.5 text-xs text-muted">{r.orderTag[row.unit]}</span>
                    {off ? <span className="ml-2 text-sm text-muted">{r.hiddenLine}</span> : null}
                  </p>
                </div>
                <div className="row-start-1 col-start-3 md:row-start-auto md:col-start-auto md:order-last">
                  <RowMenu
                    label={r.more.replace("{name}", name)}
                    items={[
                      { text: r.editService, onClick: () => setPanel(formFrom(row, tasks)) },
                      { text: off ? r.show : r.hide, onClick: () => void setActive(row, off) },
                      { text: r.deleteService, onClick: () => void askDelete(row), danger: true },
                    ]}
                  />
                </div>
                <div className={off ? "opacity-60" : ""}>{input(row, "low", r.from, bad.includes("low"))}</div>
                <div className={`col-span-2 md:col-span-1 ${off ? "opacity-60" : ""}`}>{input(row, "min", r.min, bad.includes("min"))}</div>
                <div className="tabular-nums">
                  <span className="text-sm text-muted md:sr-only">{r.colCost}: </span>
                  {gain ? (
                    <>
                      <b>{`Rs ${gain.cost.toLocaleString("en-US")}`}</b>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </div>
                <div className="col-span-2 flex flex-wrap items-center gap-1.5 tabular-nums md:col-span-1">
                  <span className="text-sm text-muted md:sr-only">{r.colProfit}: </span>
                  {gain ? (
                    <>
                      <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[13px] font-bold ${chip}`}>{gain.price}%</span>
                      <span className="inline-flex h-6 items-center rounded-full bg-line/50 px-2.5 text-[13px] font-semibold text-muted">{r.minPct.replace("{pct}", String(gain.min))}</span>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </div>
                <div className="col-span-3 flex flex-wrap items-center gap-1.5 md:col-span-1">
                  <span className="text-sm text-muted md:sr-only">{r.package}:</span>
                  {row.steps && row.steps.length > 0 ? (
                    row.steps.map((step) => (
                      <span key={step.qty} className="rounded-full bg-ok-soft px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-ok tabular-nums">
                        {step.qty}+ −{step.pct}%
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-muted">{r.none}</span>
                  )}
                </div>
                {problem ? (
                  <p id={`${row.key}-error`} className="col-span-3 text-sm font-bold text-accent md:col-span-7">
                    {r.fieldErrors[problem]}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
        {shownRows.length === 0 ? (
          <p className="flex flex-wrap items-center gap-3 p-4 text-muted">
            {r.noMatch}
            <button type="button" className="font-semibold text-accent" onClick={() => (setQuery(""), setFilter("all"))}>
              {r.clear}
            </button>
          </p>
        ) : null}
      </div>

      <p className="text-sm leading-relaxed text-muted">{r.listNote.replace("{pct}", String(costs.markup ?? 0))}</p>

      <Collapse show={missing.length > 0} gap={16}>
        <p className="flex items-start gap-2 rounded-[10px] border border-warn-line bg-warn-soft p-3.5 text-sm text-warn-text">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
          {r.missingPkr.replace("{list}", missing.map(nameOf).join(", "))}
        </p>
      </Collapse>

      {/* Sticks to the bottom while there are unsaved changes. */}
      {changed.length > 0 ? (
        <div
          data-savebar
          className="rise sticky bottom-4 z-10 flex items-center justify-end gap-3 rounded-[14px] border border-line bg-card p-3 shadow-lg"
        >
          <span className="mr-auto text-sm text-muted">
            {r.changed.replace("{n}", String(changed.length))}
          </span>
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => {
              setDrafts(toDrafts(rows));
              setFees(Object.fromEntries(rows.map((row) => [row.key, feesFromRow(row)])));
              setChecked(new Set());
              setMessage(null);
            }}
          >
            {r.undo}
          </button>
          <button
            type="button"
            className="btn btn-compact"
            disabled={busy}
            aria-busy={busy}
            onClick={save}
          >
            {r.save}
          </button>
        </div>
      ) : null}

      {target ? (
        <SetTargetDialog
          plan={targetPlan(target)}
          names={Object.fromEntries(rows.map((row) => [row.key, nameOf(row)]))}
          target={costs.targetProfit ?? 0}
          lowest={costs.lowestProfit ?? 15}
          onChange={setTarget}
          onApply={applyTarget}
          onClose={() => setTarget(null)}
        />
      ) : null}

      {testing ? (
        <TestOrderPanel rows={rows} costs={costs} onClose={() => setTesting(false)} />
      ) : null}

      </div>

      {panel ? (
        <ServicePanel
          key={panel.key ?? "new"}
          form={panel}
          costs={costs}
          tasks={tasks}
          usedIn={(id) => rows.filter((row) => row.workSteps?.some((w) => w.taskId === id)).length}
          onClose={() => setPanel(null)}
          onSaved={() => {
            setPanel(null);
            reloadAll(r.panel.saved);
          }}
          onDelete={
            panel.key
              ? () => void askDelete(rows.find((row) => row.key === panel.key)!)
              : undefined
          }
        />
      ) : null}

      <dialog tabIndex={-1}
        ref={confirm}
        className="confirm"
        aria-labelledby="delete-title"
        onCancel={onDialogCancel}
        onClose={() => setDeleting(null)}
      >
        {deleting?.state === "blocked" ? (
          <>
            <h3 id="delete-title" className="text-xl">
              {r.del.blockedTitle.replace("{name}", nameOf(deleting.row))}
            </h3>
            <p className="rounded-[10px] border border-warn-line bg-warn-soft p-3 text-sm text-warn-text">
              {r.del.blocked
                .replace("{n}", String(deleting.leads + deleting.projects))
                .replace("{leads}", String(deleting.leads))
                .replace("{projects}", String(deleting.projects))}
            </p>
            {deleting.row.active !== false ? (
              <p className="text-sm text-muted">{r.del.blockedHint}</p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                className="btn-ghost btn-compact"
                autoFocus
                onClick={() => closeDialog(confirm.current)}
              >
                {r.del.close}
              </button>
              {deleting.row.active !== false ? (
                <button
                  type="button"
                  className="btn btn-compact"
                  onClick={() => {
                    confirm.current?.close();
                    void setActive(deleting.row, false);
                  }}
                >
                  {r.del.hide}
                </button>
              ) : null}
            </div>
          </>
        ) : deleting ? (
          <>
            <h3 id="delete-title" className="text-xl">
              {r.del.title.replace("{name}", nameOf(deleting.row))}
            </h3>
            <p className="text-muted">
              {deleting.state === "checking" ? r.del.checking : r.del.body}
            </p>
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                className="btn-ghost btn-compact"
                autoFocus
                onClick={() => closeDialog(confirm.current)}
              >
                {r.del.keep}
              </button>
              <button
                type="button"
                className="btn btn-compact btn-danger"
                disabled={deleting.state !== "free"}
                onClick={() => void doDelete(deleting.row)}
              >
                {r.del.confirm}
              </button>
            </div>
          </>
        ) : null}
      </dialog>
    </div>
  );
}

/** Small "⋯" menu for one row. Closes on a pick, a click outside or Escape. */
export function RowMenu({
  label,
  items,
}: {
  label: string;
  items: { text: string; onClick: () => void; danger?: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) =>
      !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) =>
      event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={box} className="relative flex justify-end">
      <button
        type="button"
        className="btn-icon min-h-11 rounded-[10px] text-muted aria-expanded:bg-soft"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreHorizontal aria-hidden className="size-5" />
      </button>
      {open ? (
        <div
          role="menu"
          className="enter absolute top-full right-0 z-20 mt-1 w-56 rounded-xl border border-line bg-card p-1.5 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.text}
              type="button"
              role="menuitem"
              className={`flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-soft ${item.danger ? "text-danger" : ""}`}
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              {item.text}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The "?" at the top right of the table: how to read the list. Opens on hover or focus, and stays on a tap. */
function ListHelp({ markup }: { markup: number }) {
  const { t } = useLanguage();
  const h = t.rates.listHelp;
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const open = pinned || hover;
  useEffect(() => {
    if (!pinned) return;
    const away = (event: MouseEvent) => !box.current?.contains(event.target as Node) && setPinned(false);
    const key = (event: KeyboardEvent) => event.key === "Escape" && setPinned(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [pinned]);
  return (
    <span ref={box} className="relative flex justify-end" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        type="button"
        aria-label={t.rates.help}
        aria-expanded={open}
        aria-describedby={open ? "list-help" : undefined}
        className="inline-flex size-9 items-center justify-center rounded-full text-muted hover:bg-soft hover:text-text"
        onClick={() => setPinned((v) => !v)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
      >
        <CircleHelp aria-hidden className="size-[18px]" />
      </button>
      {open ? (
        <div
          id="list-help"
          role="tooltip"
          className="enter absolute top-full right-0 z-20 mt-1 w-[min(22rem,calc(100vw-3rem))] rounded-xl border border-line bg-card p-4 text-left text-sm font-normal text-text shadow-lg"
        >
          <p className="mb-2 font-semibold">{h.title}</p>
          <ul className="flex flex-col gap-2 text-muted">
            <li>{h.price}</li>
            <li>{h.min}</li>
            <li>{h.profit}</li>
            <li>{h.usd.replace("{pct}", String(markup))}</li>
            <li>{h.fee}</li>
          </ul>
        </div>
      ) : null}
    </span>
  );
}
