"use client";

import Link from "next/link";
import { CircleHelp, MoreHorizontal, Pencil, Plus, TriangleAlert } from "lucide-react";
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
import { profitLevel, profitPct, withRevisions } from "@/lib/profit";
import { refreshServices } from "@/lib/services";
import { createClient } from "@/lib/supabase/client";
import type { Task } from "@/lib/tasks";
import { ServicePanel } from "./service-panel";
import { TestOrderPanel } from "./test-order-panel";
import { openDialog,
  closeDialog,
  Collapse,
  onDialogCancel,
  ReelText,
  rollNumbers,
  shake,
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
const COLS = "grid-cols-[minmax(0,1.5fr)_8.5rem_8.5rem_5.25rem_9rem_minmax(0,1fr)_2.75rem]";
const COLS_MD = "md:grid-cols-[minmax(0,1.5fr)_8.5rem_8.5rem_5.25rem_9rem_minmax(0,1fr)_2.75rem]";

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
  onOpened,
}: {
  rows: RateRow[];
  costs: Costs;
  tasks: Task[];
  /** Open this service's panel (picked from the Tasks tab). */
  openKey?: string | null;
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
  const [message, setMessage] = useState<Message>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // Errors show after the first save try, or when a field is left.
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const changed = rows.filter(
    (row) =>
      isChanged(row, drafts.USD[row.key], "USD") ||
      isChanged(row, drafts.PKR[row.key], "PKR"),
  );
  const missing = rows.filter(
    (row) =>
      row.key !== "other" &&
      row.active !== false &&
      isBlank(drafts.PKR[row.key]),
  );
  const [panel, setPanel] = useState<ServiceForm | null>(null);
  const [help, setHelp] = useState(false);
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
  const unitOf = (row: RateRow) =>
    row.unit === "second"
      ? r.perSecond
      : row.unit === "minute"
        ? r.perMinute
        : r.perItem;
  /** "Order fee Rs 14,000 (once)": the whole-order part, kept apart from the per-unit price so it is not added to it. */
  const orderFee = (row: RateRow) => {
    const order = view === "PKR" ? row.pkrOrder : row.order;
    if (order == null) return null;
    const price = view === "PKR" ? `Rs ${order.price.toLocaleString("en-US")}` : `$${order.price.toLocaleString("en-US")}`;
    return r.orderFee.replace("{price}", price);
  };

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
  function fillUsd() {
    // Targets for every row that has PKR prices; the numbers then roll from the old USD to the new one.
    const keys: string[] = [];
    const from: number[] = [];
    const to: number[] = [];
    for (const row of rows) {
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
    toast(
      keys.length > 0
        ? r.fill.done.replace("{n}", String(keys.length))
        : r.fill.none,
    );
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

  // One unit's cost: its hours (with the studio's revision time) at the studio hour cost.
  const revisionPct = (row: RateRow) => row.bufferPct ?? costs.revisionPct ?? 10;
  function costOf(row: RateRow): number | null {
    const hours = withRevisions(row.hours ?? 0, revisionPct(row));
    return hours > 0 && costs.perHour ? Math.round(hours * costs.perHour) : null;
  }
  // Profit (% of the price) at the price and at the minimum typed in the list.
  function profitOf(row: RateRow) {
    const cost = costOf(row);
    const price = parseMoney(drafts.PKR[row.key]?.low ?? "");
    const min = parseMoney(drafts.PKR[row.key]?.min ?? "");
    if (cost == null || price == null || min == null) return null;
    return { cost, price: profitPct(price, cost), min: profitPct(min, cost) };
  }
  // USD that no longer matches PKR + abroad %: shown in the note above the list, one tap fills it again.
  const staleUsd = rows.filter((row) => {
    const pkr = drafts.PKR[row.key];
    return (["low", "min"] as const).some((f) => {
      const want = toUsd(parseMoney(pkr[f]), costs);
      return want != null && parseMoney(drafts.USD[row.key][f]) !== want;
    });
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

  async function save() {
    if (busy) return;
    const send = changedRates(rows, drafts);
    if (!send) {
      setChecked(new Set(rows.map((row) => row.key)));
      setMessage({ error: "invalid_rate" });
      return;
    }
    if (send.length === 0) return;
    setSaving(true);
    setMessage(null);
    try {
      const { error } = await createClient().rpc("save_service_rates", {
        p_rates: send,
      });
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

  function input(row: RateRow, field: Field, label: string, invalid: boolean) {
    const id = `${view}-${row.key}-${field}`;
    const spinning = spin;
    // The USD price sits small and grey inside the field, on the right.
    const usdText = drafts.USD[row.key][field].trim();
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
                from={drafts[view][row.key][field].trim() ? "0" : ""}
                to={drafts[view][row.key][field]}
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
            className={`field w-full !pl-9 !pr-12 tabular-nums ${isBlank(drafts.PKR[row.key]) ? "blank-warn" : "!bg-card"} ${painted ? "colour-now" : ""} ${spinning ? "!text-transparent" : ""}`}
            style={{ "--delay": `${startAt}s` } as React.CSSProperties}
            value={drafts[view][row.key][field]}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${row.key}-error` : undefined}
            onChange={(event) => edit(row.key, field, event.target.value)}
            onFocus={() => {
              setSpin(false);
              onIntroDone?.();
            }}
            onBlur={() => setChecked((all) => new Set(all).add(row.key))}
          />
          {usdText ? (
            <span aria-label={`USD ${usdText}`} className="pointer-events-none absolute inset-y-2.5 right-3 flex items-center border-l border-line pl-2.5 text-xs text-muted tabular-nums">
              ${usdText}
            </span>
          ) : null}
        </span>
      </label>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-label={r.help}
          aria-expanded={help}
          title={r.help}
          className="inline-flex size-9 items-center justify-center rounded-full border border-line text-muted hover:text-text"
          onClick={() => setHelp((v) => !v)}
        >
          <CircleHelp aria-hidden className="size-4" />
        </button>
        <span className="flex-1" />
        <button type="button" className="btn-ghost btn-compact" onClick={() => setTesting(true)}>
          {r.testOrder}
        </button>
        <button type="button" className="btn btn-compact" onClick={() => setPanel(emptyForm())}>
          <Plus aria-hidden className="size-4" />
          {r.addService}
        </button>
      </div>
      <Collapse show={help} gap={0}>
        <p className="max-w-prose text-muted">{r.intro}</p>
      </Collapse>

      <Collapse show={message !== null} gap={16}>
        <p role="alert" className="rounded-[10px] bg-soft p-3.5">
          {message ? r.errors[message.error] : null}
        </p>
      </Collapse>

      <CostStrip
        costs={costs}
        intro={intro}
        onSaved={() => reloadAll(r.cost.saved)}
        staleUsd={staleUsd.length}
        busy={busy}
        onFillUsd={() => (canFill ? fillUsd() : toast(r.fill.notSet))}
      />

      <div className="rounded-[14px] border border-line bg-card">
        <div className={`hidden gap-3 border-b border-line px-4 py-3 text-sm text-muted md:grid ${COLS}`}>
          <span>{r.service}</span>
          <span>{r.from}</span>
          <span>{r.min}</span>
          <span>{r.colCost}</span>
          <span>{r.colProfit}</span>
          <span>{r.package}</span>
          <span />
        </div>
        <ul ref={list}>
          {rows.map((row) => {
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
                  <p className="text-sm text-muted">
                    {unitOf(row)}
                    {off ? ` · ${r.hiddenLine}` : ""}
                  </p>
                  {orderFee(row) ? <p className="text-sm text-muted">{orderFee(row)}</p> : null}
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
                      <span className="block text-sm text-muted">{unitOf(row)}</span>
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

      {testing ? (
        <TestOrderPanel rows={rows} costs={costs} onClose={() => setTesting(false)} />
      ) : null}

      {panel ? (
        <ServicePanel
          key={panel.key ?? "new"}
          form={panel}
          costs={costs}
          tasks={tasks}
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

/** Studio cost per hour and the dollar rate (Owner only). Used to show profit at a minimum. */
function CostStrip({
  costs,
  onSaved,
  intro = false,
  staleUsd = 0,
  busy: filling = false,
  onFillUsd,
}: {
  costs: Costs;
  onSaved: () => void;
  intro?: boolean;
  /** How many USD prices no longer match PKR + abroad %. */
  staleUsd?: number;
  busy?: boolean;
  onFillUsd?: () => void;
}) {
  const { t } = useLanguage();
  const c = t.rates.cost;
  const [editing, setEditing] = useState(false);
  const [rate, setRate] = useState(
    costs.usdRate == null ? "" : String(costs.usdRate),
  );
  const [markup, setMarkup] = useState(
    costs.markup == null ? "" : String(costs.markup),
  );
  const [target, setTarget] = useState(costs.targetProfit == null ? "" : String(costs.targetProfit));
  const [revision, setRevision] = useState(costs.revisionPct == null ? "" : String(costs.revisionPct));
  const [medium, setMedium] = useState(costs.difficultyMedium == null ? "" : String(costs.difficultyMedium));
  const [hard, setHard] = useState(costs.difficultyHard == null ? "" : String(costs.difficultyHard));
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const fail = () => {
    setBad(true);
    shake(box.current);
  };
  const comma = (x: string) =>
    /^\d+$/.test(x) ? Number(x).toLocaleString("en-US") : x;
  // Counts up from 0 when the page opens.
  const count = (n: number) =>
    intro ? (
      <SlotText from="0" to={String(n)} format={comma} />
    ) : (
      n.toLocaleString("en-US")
    );
  const show = (n: number | null) =>
    n == null ? (
      <span className="font-normal text-muted">{c.notSet}</span>
    ) : (
      <>Rs {count(n)}</>
    );

  async function save() {
    const read = (s: string) => (s.trim() === "" ? null : parseMoney(s));
    // The hour cost comes from Kharcha only; the old typed number is left as it was.
    const a = costs.manualPerHour ?? null;
    const b = read(rate);
    const m = read(markup);
    const g = read(target);
    const v = read(revision);
    const dm = read(medium);
    const dh = read(hard);
    if (
      dm === null || dh === null || dm <= 1 || dh <= dm || dh > 5 ||
      Math.round(dm * 100) !== dm * 100 || Math.round(dh * 100) !== dh * 100
    )
      return fail();
    if (
      (rate.trim() && (b === null || b <= 0)) ||
      (markup.trim() && (m === null || m <= 0 || m > 500)) ||
      g === null || g < 1 || g > 80 ||
      v === null || v > 100
    )
      return fail();
    setBusy(true);
    const db = createClient();
    const [one, two, three, four] = await Promise.all([
      db.rpc("save_studio_costs", { p_cost: a, p_rate: b }),
      db.rpc("save_abroad_markup", { p_pct: m }),
      db.rpc("save_profit_settings", { p: { target: g, lowest: Math.min(costs.lowestProfit ?? 15, g), revision: v } }),
      db.rpc("save_difficulty_settings", { p: { medium: dm, hard: dh } }),
    ]);
    setBusy(false);
    if (one.error || two.error || three.error || four.error) return fail();
    setEditing(false);
    onSaved();
  }

  if (!editing)
    return (
      <div className="flex items-center gap-3 rounded-[12px] border border-line bg-card px-4 py-2.5 text-sm whitespace-nowrap">
        <div className="thin-scroll flex min-w-0 flex-1 items-center gap-x-5 overflow-x-auto">
        <span>
          <span className="text-muted">{c.studioHour}</span>{" "}
          {costs.perHour == null ? (
            <Link href="/settings/costs" className="text-xs font-semibold text-accent underline underline-offset-2">
              {c.needArtist}
            </Link>
          ) : (
            <>
              <b className="tabular-nums">{show(costs.perHour)}</b>
              <Link href="/settings/costs" className="ml-1.5 text-xs font-semibold text-accent underline underline-offset-2">
                {c.fromKharcha}
              </Link>
            </>
          )}
        </span>
        <span>
          <span className="text-muted">{c.usdRate}</span> <b className="tabular-nums">{show(costs.usdRate)}</b>
        </span>
        <span className="inline-flex items-center gap-2">
          <span>
            <span className="text-muted">{c.markup}</span>{" "}
            <b className="tabular-nums">{costs.markup == null ? <span className="font-normal text-muted">{c.notSet}</span> : <>+{count(costs.markup)}%</>}</b>
          </span>
          {onFillUsd ? (
            <button
              type="button"
              disabled={filling}
              title={c.updateUsdTip}
              className={`h-7 rounded-full border px-2.5 text-xs font-semibold ${staleUsd > 0 ? "border-warn-line bg-warn-soft text-warn-text" : "border-line text-accent"}`}
              onClick={onFillUsd}
            >
              {c.updateUsd}
              {staleUsd > 0 ? ` · ${staleUsd}` : ""}
            </button>
          ) : null}
        </span>
        <span>
          <span className="text-muted">{c.target}</span>{" "}
          <b className="tabular-nums">{costs.targetProfit == null ? <span className="font-normal text-muted">{c.notSet}</span> : <>{count(costs.targetProfit)}%</>}</b>
        </span>
        <span>
          <span className="text-muted">{c.revisions}</span>{" "}
          <b className="tabular-nums">{costs.revisionPct == null ? <span className="font-normal text-muted">{c.notSet}</span> : <>+{count(costs.revisionPct)}%</>}</b>
        </span>
        <span>
          <span className="text-muted">{c.difficulty}</span>{" "}
          <b className="tabular-nums">
            {costs.difficultyMedium == null || costs.difficultyHard == null ? (
              <span className="font-normal text-muted">{c.notSet}</span>
            ) : (
              <>
                ×{costs.difficultyMedium} / ×{costs.difficultyHard}
              </>
            )}
          </b>
        </span>
        </div>
        <button
          type="button"
          className="inline-flex min-h-9 flex-none items-center gap-1 text-sm font-semibold text-accent"
          onClick={() => setEditing(true)}
        >
          <Pencil aria-hidden className="size-3.5" />
          {c.edit}
        </button>
      </div>
    );

  return (
    <form
      ref={box}
      className="flex flex-wrap items-end gap-3 rounded-[12px] border border-line bg-card px-4 py-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {[
        { label: c.usdRate, value: rate, set: setRate, pct: false },
        { label: c.markupField, value: markup, set: setMarkup, pct: true },
        { label: c.targetField, value: target, set: setTarget, pct: true },
        { label: c.revisionField, value: revision, set: setRevision, pct: true },
        { label: c.mediumField, value: medium, set: setMedium, pct: false, x: true },
        { label: c.hardField, value: hard, set: setHard, pct: false, x: true },
      ].map((f) => (
        <label key={f.label} className="flex flex-col gap-1">
          <span className="text-muted">{f.label}</span>
          <span className={`relative ${f.pct || f.x ? "w-28" : "w-40"}`}>
            <span
              aria-hidden
              className={`pointer-events-none absolute inset-y-0 flex items-center text-muted ${f.pct || f.x ? "right-3" : "left-3"}`}
            >
              {f.x ? "×" : f.pct ? "%" : "Rs"}
            </span>
            <input
              className={`field !bg-card tabular-nums ${f.pct || f.x ? "w-28 !pr-8" : "w-40 !pl-9"}`}
              inputMode="decimal"
              value={f.value}
              aria-invalid={bad}
              onChange={(e) => {
                f.set(e.target.value);
                setBad(false);
              }}
            />
          </span>
        </label>
      ))}
      <div className="ml-auto flex gap-2.5">
        <button
          type="button"
          className="btn-ghost btn-compact"
          onClick={() => setEditing(false)}
        >
          {c.cancel}
        </button>
        <button type="submit" className="btn btn-compact" disabled={busy}>
          {c.save}
        </button>
      </div>
      {bad ? <p className="basis-full font-bold text-accent">{c.saveFailed}</p> : null}
    </form>
  );
}
