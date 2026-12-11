"use client";

import Link from "next/link";
import { EyeOff, MoreHorizontal, Plus, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useDeferredValue,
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
import { refreshServices } from "@/lib/services";
import { createClient } from "@/lib/supabase/client";
import { ServicePanel } from "./service-panel";
import { TestOrderPanel } from "./test-order-panel";
import { openDialog,
  closeDialog,
  Collapse,
  onDialogCancel,
  reduced,
  ReelText,
  rollNumbers,
  shake,
  SlideGroup,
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

/** How prices change when the list switches: "count" (digit by digit) or "reels" (slot machine). */
const ROLL_STYLE = "count" as "count" | "reels";
const Roller = ROLL_STYLE === "reels" ? ReelText : SlotText;

export function RatesTab({
  rows,
  costs,
  cur,
  setCur,
  intro = false,
  onIntroDone,
  teamHoursPerDay,
}: {
  rows: RateRow[];
  costs: Costs;
  cur: Currency;
  setCur: (c: Currency) => void;
  /** Count the numbers up from 0 (the page just opened). */
  intro?: boolean;
  onIntroDone?: () => void;
  teamHoursPerDay: number | null;
}) {
  // The toggle moves at once; the list follows a moment later so the slide never stutters.
  const view = useDeferredValue(cur);
  // Each switch of the list spins the prices in, row after row. `roll` is the switch number (0 = no spin running).
  const [seen, setSeen] = useState(view);
  // roll: which switch this is (only ever grows, so each switch counts its own landings); spin: a count is running.
  // Roll 1 is the opening count (from 0); later rolls are list switches.
  const [roll, setRoll] = useState(intro ? 1 : 0);
  const [spin, setSpin] = useState(intro);
  // Colours fade in together with the numbers rolling (not after): one wave, same order.
  const [painted, setPainted] = useState(false);
  // "Fill USD" switches the list itself and runs its own count, so that switch does not spin.
  const [quiet, setQuiet] = useState(false);
  if (seen !== view) {
    setSeen(view);
    setRoll((n) => n + 1);
    setSpin(!reduced() && !quiet);
    if (quiet) setQuiet(false);
  }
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
  /** "per second + Rs 14,000 per order" — the whole-order part, when the service has one. */
  const unitLine = (row: RateRow) => {
    const base = unitOf(row);
    const order = view === "PKR" ? row.pkrOrder : row.order;
    if (order == null) return base;
    return `${base} + ${view === "PKR" ? `Rs ${order.price.toLocaleString("en-US")}` : `$${order.price.toLocaleString("en-US")}`} ${r.perOrder}`;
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
    if (cur !== "USD") {
      setQuiet(true);
      setCur("USD");
    }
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

  // Minimum below one unit's cost (hours × hour cost), in the list being shown.
  function lossOf(row: RateRow): { cost: number; minRs: number; min: string } | null {
    const buffered = (row.hours ?? 0) * (1 + (row.bufferPct ?? 10) / 100);
    const cost = buffered > 0 && costs.perHour ? buffered * costs.perHour : null;
    const typed = parseMoney(drafts[view][row.key]?.min ?? "");
    const minRs = typed == null ? null : view === "USD" ? (costs.usdRate ? typed * costs.usdRate : null) : typed;
    if (cost == null || minRs == null || minRs >= cost) return null;
    const min = view === "USD" ? `$${typed} (Rs ${Math.round(minRs).toLocaleString("en-US")})` : `Rs ${Math.round(minRs).toLocaleString("en-US")}`;
    return { cost, minRs, min };
  }
  const belowList = rows.filter((row) => lossOf(row) != null);
  // USD typed by hand in this list stays; otherwise a PKR change fills that row's USD (+ abroad %).
  const ownUsd = useRef(new Set<string>());
  function edit(key: string, field: Field, value: string) {
    rolling.current?.kill();
    setSpin(false);
    if (view === "USD") ownUsd.current.add(`${key}:${field}`);
    const usd = view === "PKR" && !ownUsd.current.has(`${key}:${field}`) ? toUsd(parseMoney(value), costs) : null;
    setDrafts((all) => ({
      ...all,
      [view]: { ...all[view], [key]: { ...all[view][key], [field]: value } },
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
    const other: Currency = view === "PKR" ? "USD" : "PKR";
    const spinning = spin;
    // USD typed by hand (not PKR + abroad %): a light tint so it stands out from the rest.
    // Minimum below what one unit costs the studio (hours × hour cost): an orange field, like other warnings.
    const unitCost = row.hours && costs.perHour ? row.hours * (1 + (row.bufferPct ?? 10) / 100) * costs.perHour : null;
    const typed = parseMoney(drafts[view][row.key][field]);
    const asRs = typed == null ? null : view === "USD" ? (costs.usdRate ? typed * costs.usdRate : null) : typed;
    const belowCost = field === "min" && unitCost != null && asRs != null && asRs < unitCost;
    // Numbers and colours share one schedule: the whole list is spread over 1 s, so each row starts 1 s ÷ rows later.
    const startAt = rows.findIndex((x) => x.key === row.key) / Math.max(1, rows.length);
    return (
      <label
        htmlFor={id}
        className={`flex flex-col gap-1 ${belowCost ? "has-tip" : ""}`}
        data-tip={belowCost ? r.belowCost.replace("{cost}", `Rs ${Math.round(unitCost!).toLocaleString("en-US")}`) : undefined}
      >
        <span className="text-sm text-muted md:sr-only">{label}</span>
        <span className="relative">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-3 z-[1] flex items-center text-muted"
          >
            {view === "PKR" ? "Rs" : "$"}
          </span>
          {spinning ? (
            // Only the number counts; the Rs / $ sign just switches.
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-[37px] flex translate-y-px items-center text-base"
            >
              <Roller
                key={roll}
                from={
                  roll === 1 && intro
                    ? drafts[view][row.key][field].trim()
                      ? "0"
                      : ""
                    : drafts[other][row.key][field]
                }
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
            className={`field w-full !pl-9 tabular-nums ${view === "PKR" && isBlank(drafts.PKR[row.key]) ? "blank-warn" : belowCost ? "below-cost" : "!bg-card"} ${painted ? "colour-now" : ""} ${spinning ? "!text-transparent" : ""}`}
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
        </span>
      </label>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-24">
      {/* Same toggle as the Leads page. */}
      <div className="flex flex-wrap items-center gap-3">
        <SlideGroup
          kind="pill"
          active={cur}
          role="group"
          aria-label={r.list}
          className="inline-flex rounded-[10px] bg-line/50 p-[3px]"
        >
          {(["PKR", "USD"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cur === c}
              onClick={() => setCur(c)}
              className={`inline-flex min-h-9 items-center rounded-lg px-3 text-sm whitespace-nowrap ${cur === c ? "bg-card font-semibold shadow-sm" : "text-muted"}`}
            >
              {r.lists[c]}
            </button>
          ))}
        </SlideGroup>
        <p className="min-w-0 flex-1 basis-56 text-sm text-muted">
          {r.listsIntro}
        </p>
        {/* Same on both lists, so switching PKR/USD never moves anything. */}
        <button
          type="button"
          className="btn-ghost btn-compact"
          disabled={busy}
          title={
            canFill
              ? r.fill.rule
                  .replace("{pct}", String(costs.markup))
                  .replace("{rate}", String(costs.usdRate))
              : r.fill.notSet
          }
          onClick={() => (canFill ? fillUsd() : toast(r.fill.notSet))}
        >
          {r.fill.button}
        </button>
        <button
          type="button"
          className="btn-ghost btn-compact"
          onClick={() => setTesting(true)}
        >
          {r.testOrder}
        </button>
        <button
          type="button"
          className="btn btn-compact"
          onClick={() => setPanel(emptyForm())}
        >
          <Plus aria-hidden className="size-4" />
          {r.addService}
        </button>
      </div>
      <p className="max-w-prose text-muted">{r.intro}</p>

      <Collapse show={message !== null} gap={16}>
        <p role="alert" className="rounded-[10px] bg-soft p-3.5">
          {message ? r.errors[message.error] : null}
        </p>
      </Collapse>

      <CostStrip
        costs={costs}
        intro={intro}
        onSaved={() => reloadAll(r.cost.saved)}
      />

      <div className="rounded-[14px] border border-line bg-card">
        <div className="hidden grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))_minmax(0,1.15fr)_2.75rem] gap-3 border-b border-line px-4 py-3 text-sm text-muted md:grid">
          <span>{r.service}</span>
          <span>{r.from}</span>
          <span className="flex items-center gap-1.5" title={r.hidden}>
            {r.min}
            <EyeOff aria-hidden className="size-4" />
            <span className="sr-only">({r.hidden})</span>
          </span>
          <span>{r.package}</span>
          <span />
        </div>
        <ul ref={list}>
          {rows.map((row) => {
            const draft = drafts[view][row.key];
            const problem = checked.has(row.key)
              ? checkDraft(draft, view)
              : null;
            const bad = problem ? badFields(draft, view) : [];
            const name = nameOf(row);
            const off = row.active === false;
            // USD typed by hand (not PKR + abroad %): the whole row turns light grey.
            const ownRow =
              view === "USD" &&
              (["low", "min"] as const).some((f) => {
                const want = toUsd(parseMoney(drafts.PKR[row.key][f]), costs);
                return want != null && draft[f].trim() !== "" && parseMoney(draft[f]) !== want;
              });
            return (
              <li
                title={ownRow ? r.ownUsd : undefined}
                key={row.key}
                className={`grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-3 border-t border-line px-4 py-3 first:border-t-0 md:grid-cols-[minmax(0,1.5fr)_repeat(2,minmax(0,1fr))_minmax(0,1.15fr)_2.75rem] md:items-center ${isChanged(row, draft, view) ? "bg-soft/40" : ownRow ? "bg-inset" : ""}`}
              >
                <div className="col-span-2 flex min-w-0 items-start gap-2 md:col-span-1">
                <div className={`min-w-0 flex-1 ${off ? "opacity-60" : ""}`}>
                  <button
                    type="button"
                    className="text-left font-bold hover:text-accent hover:underline"
                    onClick={() => setPanel(formFrom(row))}
                  >
                    {name}
                  </button>
                  {off ? (
                    <span className="ml-2 rounded-full bg-line/60 px-2 py-0.5 text-xs font-semibold text-muted">
                      {r.hiddenChip}
                    </span>
                  ) : null}
                  <p className="text-sm text-muted">
                    {unitLine(row)}
                    {off ? ` · ${r.hiddenLine}` : ""}
                  </p>
                </div>
                {(() => {
                  const loss = lossOf(row);
                  return loss ? (
                    <WarnTip
                      label={r.belowCostLabel.replace("{name}", name)}
                      text={r.belowCostTip
                        .replace("{cost}", `Rs ${Math.round(loss.cost).toLocaleString("en-US")}`)
                        .replace("{min}", loss.min)
                        .replace("{loss}", `Rs ${Math.round(loss.cost - loss.minRs).toLocaleString("en-US")}`)}
                    />
                  ) : null;
                })()}
                </div>
                <div className="row-start-1 col-start-3 md:row-start-auto md:col-start-auto md:order-last">
                  <RowMenu
                    label={r.more.replace("{name}", name)}
                    items={[
                      {
                        text: r.editService,
                        onClick: () => setPanel(formFrom(row)),
                      },
                      {
                        text: off ? r.show : r.hide,
                        onClick: () => void setActive(row, off),
                      },
                      {
                        text: r.deleteService,
                        onClick: () => void askDelete(row),
                        danger: true,
                      },
                    ]}
                  />
                </div>
                <div className={off ? "opacity-60" : ""}>
                  {input(row, "low", r.from, bad.includes("low"))}
                </div>
                <div
                  className={`col-span-2 md:col-span-1 ${off ? "opacity-60" : ""}`}
                >
                  {input(row, "min", r.min, bad.includes("min"))}
                </div>
                <div className="col-span-3 flex flex-wrap items-center gap-1.5 md:col-span-1">
                  <span className="text-sm text-muted md:sr-only">
                    {r.package}:
                  </span>
                  {row.steps && row.steps.length > 0 ? (
                    row.steps.map((step) => (
                      <span
                        key={step.qty}
                        className="rounded-full bg-ok-soft px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-ok tabular-nums"
                      >
                        {step.qty}+ −{step.pct}%
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-muted">{r.none}</span>
                  )}
                </div>
                {problem ? (
                  <p
                    id={`${row.key}-error`}
                    className="col-span-3 text-sm font-bold text-accent md:col-span-5"
                  >
                    {r.fieldErrors[problem]}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <Collapse show={belowList.length > 0} gap={16}>
        <p className="flex items-start gap-2 rounded-[10px] border border-line bg-soft/60 p-3.5 text-sm">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none text-accent" />
          {r.belowCostNote.replace("{list}", belowList.map(nameOf).join(", "))}
        </p>
      </Collapse>

      <Collapse show={view === "PKR" && missing.length > 0} gap={16}>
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
        <TestOrderPanel rows={rows} costs={costs} teamHoursPerDay={teamHoursPerDay} onClose={() => setTesting(false)} />
      ) : null}

      {panel ? (
        <ServicePanel
          key={panel.key ?? "new"}
          form={panel}
          costs={costs}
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
/** Orange ⚠ next to a service name; tap or click shows why (works on phones, unlike a hover title). */
function WarnTip({ label, text }: { label: string; text: string }) {
  // Computer: hover (or keyboard focus) shows it, a click does nothing. Phone (no hover): a tap opens it.
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const open = pinned || hover;
  const setOpen = setPinned;
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <span ref={box} className="relative flex-none" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" aria-label={label} aria-expanded={open}
        onPointerUp={(e) => e.pointerType === "touch" && setOpen((o) => !o)}
        onFocus={() => setHover(true)} onBlur={() => setHover(false)}
        className="inline-flex size-9 items-center justify-center rounded-lg text-accent hover:bg-soft">
        <TriangleAlert aria-hidden className="size-[18px]" />
      </button>
      {open ? (
        <span role="status" className="absolute top-full right-0 z-20 mt-1 w-64 rounded-[10px] border border-line bg-card p-3 text-sm shadow-lg">
          {text}
        </span>
      ) : null}
    </span>
  );
}

function RowMenu({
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
}: {
  costs: Costs;
  onSaved: () => void;
  intro?: boolean;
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
    if (
      (rate.trim() && (b === null || b <= 0)) ||
      (markup.trim() && (m === null || m <= 0 || m > 500))
    )
      return fail();
    setBusy(true);
    const db = createClient();
    const [one, two] = await Promise.all([
      db.rpc("save_studio_costs", { p_cost: a, p_rate: b }),
      db.rpc("save_abroad_markup", { p_pct: m }),
    ]);
    setBusy(false);
    if (one.error || two.error) return fail();
    setEditing(false);
    onSaved();
  }

  if (!editing)
    return (
      <div className="flex items-start gap-4 rounded-[12px] border border-line bg-card px-4 py-3 text-sm">
        {/* Values and the note wrap on the left; Edit always stays top right. */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-1.5">
          <span>
            <span className="text-muted">{c.perHour}</span>{" "}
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
            <span className="text-muted">{c.usdRate}</span>{" "}
            <b className="tabular-nums">{show(costs.usdRate)}</b>
          </span>
          <span>
            <span className="text-muted">{c.markup}</span>{" "}
            <b className="tabular-nums">
              {costs.markup == null ? (
                <span className="font-normal text-muted">{c.notSet}</span>
              ) : (
                <>PKR + {count(costs.markup)}%</>
              )}
            </b>
          </span>
          <span className="min-w-0 flex-1 basis-60 text-xs text-muted">
            {c.note}
          </span>
        </div>
        <button
          type="button"
          className="min-h-9 flex-none text-sm font-semibold text-accent underline underline-offset-2"
          onClick={() => setEditing(true)}
        >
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
      ].map((f) => (
        <label key={f.label} className="flex flex-col gap-1">
          <span className="text-muted">{f.label}</span>
          <span className={`relative ${f.pct ? "w-28" : "w-40"}`}>
            <span
              aria-hidden
              className={`pointer-events-none absolute inset-y-0 flex items-center text-muted ${f.pct ? "right-3" : "left-3"}`}
            >
              {f.pct ? "%" : "Rs"}
            </span>
            <input
              className={`field !bg-card tabular-nums ${f.pct ? "w-28 !pr-8" : "w-40 !pl-9"}`}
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
      {bad ? <p className="basis-full font-bold text-accent">{c.bad}</p> : null}
    </form>
  );
}
