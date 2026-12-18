"use client";

import { Check, Clock, Minus, Plus, Send, Trash2, TriangleAlert, Undo2 } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { OrderSteps, useOrder } from "@/components/chat/client-order";
import { OwnerLead } from "@/components/chat/owner-lead";
import { QuoteApproval, type ApprovalRow } from "@/components/chat/quote-approval";
import { REGION_COLUMNS, RegionBox, type LeadRegion } from "@/components/chat/region-box";
import { useCurrentUser } from "@/components/current-user";
import type { ChatBrief } from "@/lib/chat";
import { useLanguage } from "@/lib/i18n";
import { CurrencyContext, useCur, useMoney } from "@/lib/money";
import { cash, type Currency } from "@/lib/order";
import {
  DISCOUNT_REASONS,
  QUOTE_COLUMNS,
  checklist,
  deliveryDate,
  linesArg,
  linesFromBrief,
  needsApproval,
  parsePrice,
  parseQty,
  quoteError,
  round2,
  shortDate,
  smallerIdeas,
  tooSoon,
  type DeliveryChoice,
  type DiscountReason,
  type Preview,
  type QuoteErrorKey,
  type QuoteLine,
  type Catalog,
  type Extra,
  type Level,
  EMPTY_CATALOG,
  type SavedQuote,
  type Unit,
} from "@/lib/quote";
import { createClient } from "@/lib/supabase/client";
import { useServiceName } from "@/lib/services";

type Section = "items" | "delivery" | "message";
const CatalogContext = createContext<Catalog>(EMPTY_CATALOG);

type Numbers = { rush: number; validDays: number; maxPct: number };
type Loaded = { currency: Currency; region: LeadRegion; saved: SavedQuote | null; lines: QuoteLine[]; rows: ApprovalRow[]; catalog: Catalog; units: Record<string, Unit>; order: string[]; numbers: Numbers };

const today = () => new Date().toISOString().slice(0, 10);

/** Salesperson's quote, as a short checklist. Numbers always come from the database (preview_quote). */
export function QuotePanel({ leadId, brief, leadOpen, onPill, refreshKey = 0 }: { leadId: string; brief: ChatBrief | null; leadOpen: boolean; onPill: (text: string | null) => void; refreshKey?: number }) {
  const { t } = useLanguage();
  const q = t.quote;
  const [loaded, setLoaded] = useState<Loaded | "loading" | "error">("loading");

  const load = useCallback(async () => {
    const supabase = createClient();
    const [quote, types, nums, lead, tasks, steps, ex] = await Promise.all([
      supabase.from("quotes").select(QUOTE_COLUMNS).eq("lead_id", leadId).neq("status", "superseded").order("version", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("service_types").select("key, unit, is_active, deleted_at").order("sort"),
      supabase.from("studio_numbers").select("key, value"),
      supabase.from("leads").select(REGION_COLUMNS).eq("id", leadId).maybeSingle(),
      supabase.from("service_tasks").select("id, name, name_ur, part").order("sort").order("name"),
      supabase.from("service_work_steps").select("service_key, task_id, per").eq("per", "unit"),
      supabase.from("service_difficulty_examples").select("service_key, part, simple, medium, hard"),
    ]);
    if (quote.error || types.error || nums.error || lead.error) return setLoaded("error");
    // Extra steps and difficulty are optional: if they cannot load, the quote still works.
    const partOf = new Map((tasks.data ?? []).map((r) => [r.id as string, r.part as string]));
    const parts: Record<string, string[]> = {};
    for (const r of steps.data ?? []) {
      const part = (r.task_id && partOf.get(r.task_id as string)) || "overall";
      (parts[r.service_key] ??= []);
      if (!parts[r.service_key].includes(part)) parts[r.service_key].push(part);
    }
    const examples: Catalog["examples"] = {};
    for (const r of ex.data ?? []) (examples[r.service_key] ??= {})[r.part] = { simple: r.simple ?? "", medium: r.medium ?? "", hard: r.hard ?? "" };
    const saved = (quote.data as SavedQuote | null) ?? null;
    const currency = saved?.currency ?? (lead.data?.currency as Currency | undefined) ?? "USD";
    // Add-ons are Tasks with an add-on price: name and price only (the minimum stays with the Owner). If they cannot load, the quote still works.
    const { data: addonRows } = await supabase.rpc("quote_addons");
    const addons: Catalog["addons"] = ((addonRows ?? []) as { id: string; name: string; name_ur: string | null; price: number | null; price_pkr: number | null; steps: { name: string; name_ur: string | null }[] }[])
      .map((a) => ({ id: a.id, name: a.name, name_ur: a.name_ur, price: Number(currency === "PKR" ? a.price_pkr : a.price), steps: a.steps ?? [] }))
      .filter((a) => Number.isFinite(a.price) && a.price > 0);
    const catalog: Catalog = { tasks: (tasks.data ?? []).map((r) => ({ id: r.id, name: r.name, name_ur: r.name_ur })), addons, parts, examples };
    let lines: QuoteLine[] = [];
    let rows: ApprovalRow[] = [];
    if (saved) {
      const { data, error } = await supabase.from("quote_lines").select("service_key, qty, unit_price, default_price, difficulty, extras").eq("quote_id", saved.id).order("sort");
      if (error) return setLoaded("error");
      lines = (data ?? []).map((l) => ({
        service: l.service_key,
        qty: Number(l.qty),
        price: Number(l.unit_price) === Number(l.default_price) ? null : Number(l.unit_price),
        difficulty: (l.difficulty ?? {}) as QuoteLine["difficulty"],
        extras: (l.extras ?? []) as Extra[],
      }));
      rows = (data ?? []).map((l) => ({ service: l.service_key, qty: Number(l.qty), price: Number(l.unit_price), normal: Number(l.default_price) }));
    }
    const units = Object.fromEntries((types.data ?? []).map((r) => [r.key, r.unit as Unit]));
    const value = (key: string, fallback: number) => Number((nums.data ?? []).find((r) => r.key === key)?.value ?? fallback);
    setLoaded({
      // A quote keeps the currency it was made in; a new one uses the lead's.
      currency,
      region: (lead.data as LeadRegion | null) ?? { currency: "USD" },
      saved,
      lines,
      rows,
      catalog,
      units,
      // Only services still on offer can be added.
      order: (types.data ?? []).filter((r) => r.is_active && !r.deleted_at).map((r) => r.key),
      numbers: { rush: value("rush_fee_pct", 0), validDays: value("quote_valid_days", 3), maxPct: value("max_discount_pct", 0) },
    });
  }, [leadId]);

  useEffect(() => {
    // Loading from the database is the effect's job; state is set when the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, brief?.status, refreshKey]);

  if (loaded === "loading") return <p className="py-10 text-center text-muted" role="status">{q.loading}</p>;
  if (loaded === "error")
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center text-muted">
        {q.loadError}
        <button type="button" className="btn-ghost" onClick={() => void load()}>{t.chat.retry}</button>
      </div>
    );
  return (
    <CurrencyContext.Provider value={loaded.currency}>
      <CatalogContext.Provider value={loaded.catalog}>
      {leadOpen ? (
        <div className="mb-4 border-b border-line pb-4">
          <RegionBox leadId={leadId} region={loaded.region} onChanged={load} />
        </div>
      ) : null}
      <QuoteBody key={`${loaded.saved?.id ?? "new"}-${loaded.saved?.status ?? ""}`} leadId={leadId} brief={brief} leadOpen={leadOpen} data={loaded} reload={load} onPill={onPill} refreshKey={refreshKey} />
      </CatalogContext.Provider>
    </CurrencyContext.Provider>
  );
}

function QuoteBody({ leadId, brief, leadOpen, data, reload, onPill, refreshKey = 0 }: { refreshKey?: number; leadId: string; brief: ChatBrief | null; leadOpen: boolean; data: Loaded; reload: () => Promise<void>; onPill: (text: string | null) => void }) {
  const money = useMoney();
  const { t } = useLanguage();
  const q = t.quote;
  const { saved, units, numbers } = data;
  const briefConfirmed = brief?.status === "confirmed";
  const { role } = useCurrentUser();
  const decides = (role === "sales_lead" || role === "owner") && saved?.status === "needs_approval" && leadOpen;
  const name = useServiceName();

  // A sent quote stays on show until the Salesperson starts a new version.
  const [revising, setRevising] = useState(false);
  const [lines, setLines] = useState<QuoteLine[]>(() => (data.lines.length ? data.lines : linesFromBrief(brief, units)));
  const [target, setTarget] = useState<number | null>(saved?.target_total != null ? Number(saved.target_total) : null);
  const [reason, setReason] = useState<DiscountReason | null>(saved?.discount_reason ?? null);
  const [wanted, setWanted] = useState<string | null>(brief?.wanted_by ?? (saved?.deadline || null));
  // Restored from a saved quote; a new one asks the Salesperson when the client's date is too soon.
  const [choice, setChoice] = useState<DeliveryChoice | null>(
    !saved?.deadline ? null : saved.rush ? "rush" : saved.deadline === (brief?.wanted_by ?? null) ? "ask" : "earliest",
  );
  const [revisions, setRevisions] = useState(saved?.free_revisions ?? 2);
  const [note, setNote] = useState(saved?.note_to_client ?? "");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [expanded, setExpanded] = useState<Section | null | "auto">("auto");
  const [busy, setBusy] = useState<"send" | "withdraw" | null>(null);
  const [error, setError] = useState<QuoteErrorKey | null>(null);
  const [draft, setDraft] = useState<"idle" | "saving" | "saved">("idle");
  const dirty = useRef(false);

  const earliest = preview?.earliest ?? null;
  const day = today();
  const deadline = deliveryDate(choice, wanted, earliest, day);
  const soon = Boolean(wanted && wanted >= day && tooSoon(wanted, earliest));
  const rush = soon && choice === "rush";

  // Live numbers from the database.
  useEffect(() => {
    if (!briefConfirmed || lines.length === 0) return;
    let live = true;
    const timer = setTimeout(async () => {
      const { data: result, error: failed } = await createClient().rpc("preview_quote", {
        p_lead: leadId,
        p_lines: linesArg(lines),
        p_target: target,
        p_rush: rush,
        p_deadline: deadline,
      });
      if (!live) return;
      if (failed) setError(quoteError(failed));
      else {
        setPreview(result as Preview);
        setError((e) => (e === "invalid_lines" || e === "invalid_total" ? null : e));
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [briefConfirmed, leadId, lines, target, rush, deadline]);

  const shown = lines.length === 0 ? null : preview;
  const ticks = checklist({ briefConfirmed, preview: shown, lines, reason, deadline });
  const left = [ticks.brief, ticks.items, ticks.delivery].filter((x) => !x).length;
  const approval = needsApproval(shown);
  const editable = leadOpen && briefConfirmed;

  const saveArgs = useCallback(
    () => ({
      p_lead: leadId,
      p_lines: linesArg(lines),
      p_target: target,
      p_rush: rush,
      p_deadline: deadline,
      p_free_revisions: revisions,
      p_note: note.trim() || null,
      p_reason: shown && shown.discount > 0 ? reason : null,
    }),
    [leadId, lines, target, rush, deadline, revisions, note, reason, shown],
  );

  // Quietly keep a draft so nothing is lost on reload.
  useEffect(() => {
    if (!dirty.current || !editable || !shown || lines.length === 0) return;
    if (shown.discount > 0 && !reason) return;
    const timer = setTimeout(async () => {
      setDraft("saving");
      const { error: failed } = await createClient().rpc("save_quote", saveArgs());
      setDraft(failed ? "idle" : "saved");
    }, 1200);
    return () => clearTimeout(timer);
  }, [saveArgs, editable, shown, lines.length, reason]);

  const touch = () => {
    dirty.current = true;
    setDraft("idle");
  };
  const changeLines = (next: QuoteLine[]) => {
    touch();
    setLines(next);
    // A total agreed for the old lines no longer fits.
    setTarget(null);
  };

  async function guarded<T>(call: () => PromiseLike<{ data: T; error: { code?: string; message?: string } | null }>) {
    if (!navigator.onLine) {
      setError("offline");
      return null;
    }
    try {
      const { data: result, error: failed } = await call();
      if (failed) {
        setError(quoteError(failed));
        return null;
      }
      return { result };
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
      return null;
    }
  }

  async function send() {
    if (busy) return;
    setBusy("send");
    setError(null);
    const supabase = createClient();
    const savedId = await guarded(() => supabase.rpc("save_quote", saveArgs()));
    if (savedId) {
      const done = await guarded(() => supabase.rpc("submit_quote", { p_quote: savedId.result as string }));
      if (done) await reload();
    }
    setBusy(null);
  }

  async function withdraw() {
    if (busy || !saved) return;
    setBusy("withdraw");
    setError(null);
    if (await guarded(() => createClient().rpc("withdraw_quote", { p_quote: saved.id }))) await reload();
    setBusy(null);
  }

  // Short status for the panel header.
  const showStatus = decides ? false : saved?.status === "needs_approval" || (saved?.status === "sent" && !revising) || (!leadOpen && saved);
  const pill = saved?.status === "accepted"
    ? q.pillAccepted
    : decides
    ? q.approve.pillNeeds
    : showStatus
    ? saved?.status === "needs_approval"
      ? q.pillWaiting
      : q.pillSent
    : left === 0
      ? q.ready
      : left === 1
        ? q.leftOne
        : q.leftMany.replace("{n}", String(left));
  useEffect(() => onPill(pill), [onPill, pill]);
  useEffect(() => () => onPill(null), [onPill]);

  const alert = error ? (
    <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
      <TriangleAlert aria-hidden className="size-4 flex-none" />
      {q.errors[error]}
    </p>
  ) : null;

  if (saved?.status === "accepted") return <StaffOrder leadId={leadId} refreshKey={refreshKey} isOwner={role === "owner"} />;

  if (decides && saved)
    return <QuoteApproval saved={saved} rows={data.rows} units={units} maxPct={numbers.maxPct} isOwner={role === "owner"} reload={reload} />;

  // Waiting for the Sale Lead, or already with the client.
  if (saved?.status === "needs_approval" || (saved?.status === "sent" && !revising) || (!leadOpen && saved)) {
    const waiting = saved.status === "needs_approval";
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5 rounded-xl bg-soft px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold">
            {waiting ? <Clock aria-hidden className="size-4 text-accent" /> : <Check aria-hidden className="size-4 text-accent" />}
            {waiting ? q.waiting : q.sent}
            <span className="ml-auto text-sm font-normal text-muted">{q.version.replace("{n}", String(saved.version))}</span>
          </span>
          <span className="text-sm text-muted">
            {waiting
              ? q.waitingNote
              : q.sentNote
                  .replace("{total}", money(Number(saved.client_total)))
                  .replace("{date}", saved.deadline ? shortDate(saved.deadline) : "-")
                  .replace("{valid}", saved.valid_until ? shortDate(saved.valid_until.slice(0, 10)) : "-")}
          </span>
        </div>
        {waiting ? (
          <p className="flex items-baseline justify-between text-sm">
            <span className="text-muted">{q.total}</span>
            <b className="tabular-nums">{money(Number(saved.client_total))}</b>
          </p>
        ) : null}
        {alert}
        {leadOpen ? (
          waiting ? (
            <button type="button" className="btn-ghost" disabled={busy !== null} onClick={() => void withdraw()}>
              <Undo2 aria-hidden className="size-4" />
              {q.withdraw}
            </button>
          ) : (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setRevising(true);
                dirty.current = true;
              }}
            >
              {q.newVersion}
            </button>
          )
        ) : null}
      </div>
    );
  }

  const below = shown?.below_min.length ? shown.below_min.map(name).join(", ") : null;
  const nextText = !ticks.brief
    ? q.nextBrief
    : !ticks.items
      ? below
        ? q.nextBelow
        : shown && shown.discount > 0 && !reason
          ? q.nextReason
          : q.nextItems
      : !ticks.delivery
        ? q.nextDelivery
        : q.nextSend;
  const current: Section | null = !ticks.brief ? null : !ticks.items ? "items" : !ticks.delivery ? "delivery" : null;
  const open = expanded === "auto" ? current : expanded;
  const toggle = (section: Section) => setExpanded(open === section ? null : section);
  const rushTotal = shown ? round2(shown.final_total * (1 + numbers.rush / 100)) : 0;
  const budget = brief?.budget_usd != null ? Number(brief.budget_usd) : null;
  const state = (section: Section, done: boolean) => (done ? "done" : current === section ? "now" : "todo");

  return (
    <div className="flex flex-col gap-5">
      {saved?.status === "rejected" && saved.decision_note ? (
        <div className="rounded-xl bg-soft px-4 py-3 text-sm">
          {q.rejected}
          <span className="mt-0.5 block font-semibold">{saved.decision_note}</span>
        </div>
      ) : null}

      <p className="rounded-xl bg-soft px-4 py-3 text-sm">
        <b>{q.next}</b> {nextText}
      </p>

      <ol className="flex flex-col gap-1.5">
        <Item state={ticks.brief ? "done" : "now"} title={q.brief} sub={briefConfirmed ? q.briefDone : q.briefWait} />

        <Item
          state={state("items", ticks.items)}
          disabled={!briefConfirmed}
          open={open === "items"}
          onToggle={() => toggle("items")}
          title={q.items}
          sub={
            shown
              ? (shown.discount > 0 || shown.lines_total !== shown.default_total ? q.itemsChanged : Number(shown.package_saving ?? 0) > 0 ? q.itemsPackage : q.itemsNormal)
                  .replace("{n}", String(lines.length))
                  .replace("{total}", money(shown.final_total))
              : undefined
          }
          extra={
            editable && shown && budget !== null && shown.final_total > budget ? (
              <BudgetCard
                budget={budget}
                preview={shown}
                units={units}
                name={name}
                reason={reason}
                maxPct={numbers.maxPct}
                onTarget={(total, why) => {
                  touch();
                  setTarget(total);
                  setReason(why);
                }}
                onQty={(index, qty) => changeLines(lines.map((l, j) => (j === index ? { ...l, qty } : l)))}
              />
            ) : null
          }
        >
          {editable ? (
            <Items
              lines={lines}
              preview={shown}
              units={units}
              order={data.order}
              name={name}
              reason={reason}
              maxPct={numbers.maxPct}
              below={below}
              onLines={changeLines}
              onReason={(why) => {
                touch();
                setReason(why);
              }}
              onRemoveDiscount={() => {
                touch();
                setTarget(null);
                setReason(null);
                setLines(lines.map((l) => ({ ...l, price: null })));
              }}
            />
          ) : null}
        </Item>

        <Item
          state={state("delivery", ticks.delivery)}
          disabled={!briefConfirmed}
          open={open === "delivery"}
          onToggle={() => toggle("delivery")}
          title={q.delivery}
          sub={
            !briefConfirmed
              ? undefined
              : deadline
                ? (rush ? q.withRush : "{date}").replace("{date}", shortDate(deadline)).replace("{pct}", String(numbers.rush))
                : wanted && wanted >= day
                  ? q.wants.replace("{date}", shortDate(wanted))
                  : undefined
          }
        >
          {editable ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-3 rounded-xl bg-inset p-3">
                <p className="text-sm font-semibold">
                  <span>
                    {wanted && wanted >= day ? q.wants.replace("{date}", shortDate(wanted)) : q.noWanted}{" "}
                    {earliest ? (wanted && wanted >= day && !soon ? q.onTime : q.canBy.replace("{date}", shortDate(earliest))) : null}
                  </span>
                </p>
                {soon && earliest && wanted ? (
                  <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 text-sm text-muted">{q.offerQ}</legend>
                    <Choice name="delivery" checked={choice === "earliest"} onChange={() => { touch(); setChoice("earliest"); }} label={q.choiceEarliest.replace("{date}", shortDate(earliest))} note={q.choiceEarliestNote} />
                    <Choice
                      name="delivery"
                      checked={choice === "rush"}
                      onChange={() => { touch(); setChoice("rush"); }}
                      label={q.choiceRush.replace("{date}", shortDate(wanted)).replace("{pct}", String(numbers.rush))}
                      note={q.choiceRushNote.replace("{total}", money(rushTotal))}
                    />
                    <Choice name="delivery" checked={choice === "ask"} onChange={() => { touch(); setChoice("ask"); }} label={q.choiceAsk.replace("{date}", shortDate(wanted))} note={q.choiceAskNote} />
                  </fieldset>
                ) : null}
                {!brief?.wanted_by ? (
                  <label className="flex flex-col gap-1.5 text-sm text-muted">
                    {q.sooner}
                    <input
                      type="date"
                      className="field bg-card text-text"
                      min={day}
                      value={wanted ?? ""}
                      aria-label={q.clientDate}
                      onChange={(e) => {
                        touch();
                        setWanted(e.target.value || null);
                      }}
                    />
                  </label>
                ) : null}
              </div>
              <Stepper
                label={q.revisions}
                value={revisions}
                min={0}
                max={20}
                less={q.less}
                more={q.more}
                onChange={(n) => {
                  touch();
                  setRevisions(n);
                }}
              />
            </div>
          ) : null}
        </Item>

        <Item
          state={note.trim() ? "done" : "todo"}
          disabled={!briefConfirmed}
          open={open === "message"}
          onToggle={() => toggle("message")}
          title={q.message}
          sub={note.trim() ? note.trim() : q.messageHint}
        >
          {editable ? (
            <label className="flex flex-col">
              <span className="sr-only">{q.message}</span>
              <textarea
                className="field min-h-24 bg-card py-2.5"
                maxLength={1000}
                autoFocus
                value={note}
                onChange={(e) => {
                  touch();
                  setNote(e.target.value);
                }}
              />
            </label>
          ) : null}
        </Item>
      </ol>

      <div className="flex flex-col gap-2">
        {shown && left === 0 ? (
          <p className="flex items-baseline justify-between text-sm">
            <span className="text-muted">{q.validFor.replace("{n}", String(revisions)).replace("{days}", String(numbers.validDays))}</span>
            <b className="tabular-nums">{money(shown.client_total)}</b>
          </p>
        ) : null}
        {alert}
        <button type="button" className="btn disabled:opacity-50" disabled={!editable || left > 0 || busy !== null || !shown} onClick={() => void send()}>
          <Send aria-hidden className="size-4" />
          {busy === "send" ? q.sending : approval ? q.sendApproval : q.send}
        </button>
        <span className="text-center text-xs text-muted" role="status">
          {left > 0 ? q.sendHint : approval ? q.approvalHint : draft === "saving" ? q.saving : draft === "saved" ? q.saved : null}
        </span>
      </div>
    </div>
  );
}

type ItemState = "done" | "now" | "todo";

/** One checklist row. Tick = done, ring with clock = do this now, empty ring = later. The open row sits in a soft box. */
function Item({
  state,
  disabled,
  open,
  onToggle,
  title,
  sub,
  extra,
  children,
}: {
  state: ItemState;
  disabled?: boolean;
  open?: boolean;
  onToggle?: () => void;
  title: string;
  sub?: string;
  extra?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useLanguage();
  const q = t.quote;
  const canOpen = Boolean(onToggle && !disabled && children);
  const head = (
    <>
      <span
        aria-hidden
        className={`flex size-6 flex-none items-center justify-center rounded-full transition-colors duration-200 ${
          state === "done" ? "bg-btn text-on" : state === "now" ? "text-btn" : "border-[1.5px] border-line"
        }`}
      >
        {/* The clock's own circle is the ring, drawn a touch larger so it matches the 24px circles. */}
        {state === "done" ? <Check className="size-3.5" strokeWidth={2.5} /> : state === "now" ? <Clock className="size-7 flex-none" style={{ strokeWidth: 1.5 }} /> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="text-sm font-semibold">
          {title}
          {state === "done" ? <span className="sr-only">, {q.done}</span> : null}
        </span>
        {sub ? <span className="line-clamp-2 text-[13px] text-muted">{sub}</span> : null}
        {canOpen && !open && state === "done" ? <span className="mt-1.5 text-[13px] font-semibold text-accent">{q.open}</span> : null}
      </span>
    </>
  );
  return (
    <li className={`flex flex-col gap-3 py-2.5 ${disabled ? "opacity-50" : ""}`}>
      {canOpen ? (
        <button type="button" className="-m-1 flex items-start gap-3 rounded-xl p-1" aria-expanded={open} onClick={onToggle}>
          {head}
        </button>
      ) : (
        <div className="flex items-start gap-3">{head}</div>
      )}
      {extra}
      {open && canOpen ? <div className="enter">{children}</div> : null}
    </li>
  );
}

function Items(props: {
  lines: QuoteLine[];
  preview: Preview | null;
  units: Record<string, Unit>;
  order: string[];
  name: (key: string) => string;
  reason: DiscountReason | null;
  maxPct: number;
  below: string | null;
  onLines: (lines: QuoteLine[]) => void;
  onReason: (reason: DiscountReason) => void;
  onRemoveDiscount: () => void;
}) {
  const money = useMoney();
  const { t } = useLanguage();
  const q = t.quote;
  const { lines, preview, units, name } = props;
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const unitWord = (service: string, n: number) => (n === 1 ? q.unitOne : q.unit)[units[service] ?? "each"];
  const priceOf = (i: number) => lines[i].price ?? preview?.lines[i]?.default ?? 0;
  const pkg = (i: number) => Number(preview?.lines[i]?.package_pct ?? 0);
  const free = props.order.filter((key) => !lines.some((l) => l.service === key));

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-line">
        {lines.map((line, i) =>
          editing === i ? (
            <li key={line.service} className="py-2">
              <LineEditor
                line={line}
                title={name(line.service)}
                unit={units[line.service] ?? "each"}
                normal={preview?.lines[i]?.default ?? null}
                previewLine={preview?.lines[i]}
                onDone={(next) => {
                  props.onLines(lines.map((l, j) => (j === i ? next : l)));
                  setEditing(null);
                }}
                onRemove={
                  lines.length > 1
                    ? () => {
                        props.onLines(lines.filter((_, j) => j !== i));
                        setEditing(null);
                      }
                    : undefined
                }
              />
            </li>
          ) : (
            <li key={line.service}>
              <button
                type="button"
                className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors duration-150 hover:bg-bg/70 active:bg-soft"
                onClick={() => setEditing(i)}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm">{name(line.service)}</span>
                  <span className="text-xs text-muted">
                    {line.qty} {unitWord(line.service, line.qty)}
                  </span>
                  {preview?.lines[i]?.extras?.some((e) => e.addon_id) ? (
                    <span className="truncate text-xs text-muted">
                      {preview.lines[i].extras?.filter((e) => e.addon_id).map((e) => `${e.qty} × ${e.name}`).join(" · ")}
                    </span>
                  ) : null}
                  {pkg(i) > 0 ? (
                    <span className="mt-1 inline-flex self-start rounded-full bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">
                      {q.packagePill.replace("{pct}", String(pkg(i)))}
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-col items-end text-sm font-semibold tabular-nums">
                  {pkg(i) > 0 && lines[i].price === null ? (
                    <s className="text-xs font-normal text-muted">{money(round2(line.qty * (preview?.lines[i]?.list ?? 0)))}</s>
                  ) : null}
                  {money(round2(line.qty * priceOf(i)))}
                </span>
              </button>
            </li>
          ),
        )}
      </ul>

      <div className="flex items-center gap-2">
        <span className="mr-auto text-xs text-muted">{q.tapHint}</span>
        {free.length > 0 && lines.length < 20 && !adding ? (
          <button type="button" className="inline-flex min-h-9 flex-none items-center gap-1 text-sm font-semibold whitespace-nowrap text-accent" onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-4" />
            {q.addItem}
          </button>
        ) : null}
      </div>

      {adding ? (
        <label className="enter flex flex-col gap-1.5 text-sm text-muted">
          {q.pickService}
          <select
            className="field bg-card text-text"
            autoFocus
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) props.onLines([...lines, { service: e.target.value, qty: 1, price: null }]);
              setAdding(false);
            }}
            onBlur={() => setAdding(false)}
          >
            <option value="" disabled>{q.pickService}</option>
            {free.map((key) => <option key={key} value={key}>{name(key)}</option>)}
          </select>
        </label>
      ) : null}

      {preview && preview.discount > 0 ? (
        <div className="flex flex-col gap-2.5 rounded-xl bg-inset p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted">{q.discount.replace("{pct}", String(preview.discount_pct))}</span>
            <span className="tabular-nums">−{money(preview.discount)}</span>
          </div>
          <OffNote off={preview.discount} pct={preview.discount_pct} maxPct={props.maxPct} />
          <ReasonSelect value={props.reason} onChange={props.onReason} />
          <button type="button" className="inline-flex min-h-9 items-center gap-1.5 self-start font-semibold text-accent" onClick={props.onRemoveDiscount}>
            <Undo2 aria-hidden className="size-4" />
            {q.removeDiscount}
          </button>
        </div>
      ) : null}

      {props.below ? (
        <p role="alert" className="flex items-start gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
          {q.belowMin.replace("{services}", props.below)}
        </p>
      ) : null}
    </div>
  );
}

/** Yellow card when the client's budget is lower. Tools open only on tap. */
function BudgetCard(props: {
  budget: number;
  preview: Preview;
  units: Record<string, Unit>;
  name: (key: string) => string;
  reason: DiscountReason | null;
  maxPct: number;
  onTarget: (total: number, reason: DiscountReason) => void;
  onQty: (index: number, qty: number) => void;
}) {
  const money = useMoney();
  const { t } = useLanguage();
  const q = t.quote;
  const { budget, preview } = props;
  const [tool, setTool] = useState<"match" | "smaller" | null>(null);
  const [pick, setPick] = useState(0);
  const ideas = useMemo(() => smallerIdeas(preview, budget), [preview, budget]);
  const gap = round2(preview.final_total - budget);
  const unitWord = (service: string, n: number) => (n === 1 ? q.unitOne : q.unit)[props.units[service] ?? "each"];

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-3 rounded-xl border border-warn-line bg-warn-soft p-3">
        <div className="flex items-start gap-2">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none text-warn-text" />
          <div className="flex flex-col">
            <b>{q.budget.replace("{amount}", money(budget))}</b>
            <span className="text-muted">{q.budgetGap.replace("{amount}", money(gap))}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
        {(["match", "smaller"] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-expanded={tool === key}
            className={`min-h-9 rounded-full border px-3 text-[13px] font-semibold transition-colors ${tool === key ? "border-chip-line bg-chip text-chip-text" : "border-line bg-card hover:border-muted"}`}
            onClick={() => setTool(tool === key ? null : key)}
          >
            {key === "match" ? q.matchBudget : q.makeSmaller}
          </button>
        ))}
        </div>
      </div>

      {tool === "match" ? (
        <MatchBudget
          budget={budget}
          defaultTotal={preview.default_total}
          maxPct={props.maxPct}
          reason={props.reason}
          onApply={(total, why) => {
            props.onTarget(total, why);
            setTool(null);
          }}
        />
      ) : null}

      {tool === "smaller" ? (
        <div className="enter flex flex-col gap-2">
          {ideas.length === 0 ? (
            <span className="text-muted">{q.noIdeas}</span>
          ) : (
            <>
              <span className="text-muted">{q.ideasTitle.replace("{amount}", money(budget))}</span>
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">{q.makeSmaller}</legend>
                {ideas.map((idea, i) => (
                  <Choice
                    key={idea.service}
                    name="smaller"
                    checked={pick === i}
                    onChange={() => setPick(i)}
                    label={q.idea
                      .replace("{to}", String(idea.to))
                      .replace("{unit}", unitWord(idea.service, idea.to))
                      .replace("{service}", props.name(idea.service).toLowerCase())
                      .replace("{from}", String(idea.from))}
                    note={q.ideaNote.replace("{total}", money(idea.total))}
                  />
                ))}
              </fieldset>
              <button
                type="button"
                className="btn-ghost !min-h-10 text-sm"
                onClick={() => {
                  const idea = ideas[Math.min(pick, ideas.length - 1)];
                  props.onQty(idea.index, idea.to);
                  setTool(null);
                }}
              >
                {q.useThis}
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function LineEditor({ line, title, unit, normal, previewLine, onDone, onRemove }: { line: QuoteLine; title: string; unit: Unit; normal: number | null; previewLine?: Preview["lines"][number]; onDone: (line: QuoteLine) => void; onRemove?: () => void }) {
  const cur = useCur();
  const money = useMoney();
  const { t } = useLanguage();
  const q = t.quote;
  const [qty, setQty] = useState(String(line.qty));
  const [price, setPrice] = useState(String(line.price ?? normal ?? ""));
  const [bad, setBad] = useState(false);
  const [difficulty, setDifficulty] = useState<NonNullable<QuoteLine["difficulty"]>>(line.difficulty ?? {});
  const [extras, setExtras] = useState<Extra[]>(line.extras ?? []);
  const n = parseQty(qty);
  const p = parsePrice(price);

  return (
    <form
      className="enter flex flex-col gap-3 rounded-xl border border-line bg-card p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (n === null || p === null) return setBad(true);
        const changed = JSON.stringify(difficulty) !== JSON.stringify(line.difficulty ?? {}) || JSON.stringify(extras) !== JSON.stringify(line.extras ?? []);
        // Difficulty or extra steps change the normal price: the new price comes from the database.
        onDone({ ...line, qty: n, price: changed ? null : normal !== null && p === normal ? null : p, difficulty, extras });
      }}
    >
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <b className="truncate">{title}</b>
        <b className="tabular-nums">{n !== null && p !== null ? money(round2(n * p)) : "-"}</b>
      </div>
      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5 text-xs text-muted">
          <span id={`qty-${line.service}`}>{q.qtyLabel[unit]}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" className="flex size-10 items-center justify-center rounded-lg border border-line text-text disabled:opacity-40" aria-label={q.less} disabled={n === null || n <= 1} onClick={() => n && setQty(String(n - 1))}>
              <Minus aria-hidden className="size-4" />
            </button>
            <input
              className="h-10 w-12 rounded-lg text-center text-base text-text tabular-nums focus-visible:outline-none"
              inputMode="numeric"
              aria-labelledby={`qty-${line.service}`}
              aria-invalid={bad && n === null}
              value={qty}
              onChange={(e) => {
                setQty(e.target.value);
                setBad(false);
              }}
            />
            <button type="button" className="flex size-10 items-center justify-center rounded-lg border border-line text-text" aria-label={q.more} onClick={() => setQty(String((n ?? 0) + 1))}>
              <Plus aria-hidden className="size-4" />
            </button>
          </div>
        </div>
        <label className="ml-auto flex w-32 flex-col gap-1.5 text-xs text-muted">
          {cur(q.priceEach)}
          <input
            className="field !min-h-10 bg-card text-right text-text tabular-nums"
            inputMode="decimal"
            aria-invalid={bad && p === null}
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              setBad(false);
            }}
          />
        </label>
      </div>
      <DifficultyAndExtras service={line.service} difficulty={difficulty} extras={extras} onDifficulty={setDifficulty} onExtras={setExtras} previewLine={previewLine} />
      {normal !== null && p !== null && p !== normal ? <span className="text-xs text-muted">{q.normalPrice.replace("{price}", money(normal))}</span> : null}
      {bad ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="size-4 flex-none" />
          {q.badNumber}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        {onRemove ? (
          <button type="button" className="inline-flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-accent" onClick={onRemove}>
            <Trash2 aria-hidden className="size-4" />
            {q.remove}
          </button>
        ) : null}
        <button type="submit" className="btn-ghost ml-auto !min-h-10 text-sm">{q.done}</button>
      </div>
    </form>
  );
}

const LEVELS: Level[] = ["simple", "medium", "hard"];

/** "How hard is it?" for each Part of the service, and the service's add-ons (its own price each, how many). */
function DifficultyAndExtras({ service, difficulty, extras, onDifficulty, onExtras, previewLine }: {
  service: string;
  difficulty: NonNullable<QuoteLine["difficulty"]>;
  extras: Extra[];
  onDifficulty: (next: NonNullable<QuoteLine["difficulty"]>) => void;
  onExtras: (next: Extra[]) => void;
  previewLine?: Preview["lines"][number];
}) {
  const catalog = useContext(CatalogContext);
  const money = useMoney();
  const { t, language } = useLanguage();
  const q = t.quote;
  const parts = catalog.parts[service] ?? [];
  const addons = catalog.addons;
  const qtyOf = (id: string) => extras.find((e): e is { addon_id: string; qty: number } => "addon_id" in e && e.addon_id === id)?.qty ?? 0;
  const setQty = (id: string, n: number) => {
    const rest = extras.filter((e) => !("addon_id" in e && e.addon_id === id));
    onExtras(n > 0 ? [...rest, { addon_id: id, qty: n }] : rest);
  };
  // Old quotes may still hold library steps priced by hours: they keep their price and can be removed.
  const oldSteps = extras.filter((e): e is { task_id: string } => "task_id" in e);
  const taskName = (id: string) => {
    const task = catalog.tasks.find((x) => x.id === id);
    return (language === "ur-Latn" && task?.name_ur) || task?.name || id;
  };
  const priceOf = (id: string) => previewLine?.extras?.find((e) => e.task_id === id)?.price;
  if (!parts.length && !addons.length && !oldSteps.length) return null;
  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      {parts.map((part) => {
        const level = difficulty[part] ?? "simple";
        const example = catalog.examples[service]?.[part]?.[level];
        return (
          <div key={part} className="flex flex-col gap-1.5">
            <span className="text-xs text-muted">{q.howHard.replace("{part}", q.parts[part as keyof typeof q.parts] ?? part)}</span>
            <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-lg bg-soft p-1">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={level === l}
                  className={`min-h-9 rounded-md text-sm transition-colors duration-200 ${level === l ? "bg-chip font-semibold text-chip-text" : "text-muted"}`}
                  onClick={() => {
                    const next = { ...difficulty };
                    if (l === "simple") delete next[part];
                    else next[part] = l;
                    onDifficulty(next);
                  }}
                >
                  {q.levels[l]}
                </button>
              ))}
            </div>
            {example ? <span className="text-xs text-muted">{example}</span> : null}
          </div>
        );
      })}
      {addons.length ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted">{q.addons}</span>
          {addons.map((a) => {
            const n = qtyOf(a.id);
            return (
              <div key={a.id} className="flex items-center gap-2 text-sm">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={`truncate ${n ? "font-semibold" : ""}`}>{(language === "ur-Latn" && a.name_ur) || a.name}</span>
                  <span className="text-xs text-muted tabular-nums">{q.addonEach.replace("{price}", money(a.price))}</span>
                  {a.steps.length ? (
                    <span className="text-xs text-muted">{q.addonIncludes.replace("{steps}", a.steps.map((st) => (language === "ur-Latn" && st.name_ur) || st.name).join(", "))}</span>
                  ) : null}
                </span>
                <button type="button" className="flex size-10 items-center justify-center rounded-lg border border-line text-text disabled:opacity-40" aria-label={q.addonLess.replace("{name}", a.name)} disabled={n === 0} onClick={() => setQty(a.id, n - 1)}>
                  <Minus aria-hidden className="size-4" />
                </button>
                <span className="w-6 text-center tabular-nums">{n}</span>
                <button type="button" className="flex size-10 items-center justify-center rounded-lg border border-line text-text disabled:opacity-40" aria-label={q.addonMore.replace("{name}", a.name)} disabled={n >= 50} onClick={() => setQty(a.id, n + 1)}>
                  <Plus aria-hidden className="size-4" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
      {oldSteps.length ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted">{q.extraSteps}</span>
          {oldSteps.map((e) => (
            <div key={e.task_id} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{taskName(e.task_id)}</span>
              {priceOf(e.task_id) !== undefined ? <b className="tabular-nums">{money(priceOf(e.task_id) ?? 0)}</b> : null}
              <button type="button" className="flex size-8 items-center justify-center rounded-lg text-muted hover:text-accent" aria-label={q.remove} onClick={() => onExtras(extras.filter((x) => x !== e))}>
                <Trash2 aria-hidden className="size-4" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function MatchBudget({ budget, defaultTotal, maxPct, reason, onApply }: { budget: number; defaultTotal: number; maxPct: number; reason: DiscountReason | null; onApply: (total: number, why: DiscountReason) => void }) {
  const cur = useCur();
  const { t } = useLanguage();
  const q = t.quote;
  const [total, setTotal] = useState(budget.toFixed(2));
  const [why, setWhy] = useState<DiscountReason | null>(reason ?? "client_budget");
  const n = parsePrice(total);
  const off = n !== null && n > 0 ? round2(defaultTotal - n) : null;
  const pct = off !== null && defaultTotal > 0 ? round2((off * 100) / defaultTotal) : 0;

  return (
    <div className="enter flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-muted">
        {cur(q.targetLabel)}
        <input className="field text-text tabular-nums" inputMode="decimal" value={total} aria-invalid={n === null || n <= 0} onChange={(e) => setTotal(e.target.value)} />
      </label>
      <ReasonSelect value={why} onChange={setWhy} />
      {off !== null && off > 0 ? <OffNote off={off} pct={pct} maxPct={maxPct} /> : null}
      <button type="button" className="btn btn-compact disabled:opacity-50" disabled={n === null || n <= 0 || !why} onClick={() => n && why && onApply(n, why)}>
        {q.apply}
      </button>
    </div>
  );
}

function OffNote({ off, pct, maxPct }: { off: number; pct: number; maxPct: number }) {
  const money = useMoney();
  const { t } = useLanguage();
  const q = t.quote;
  const over = pct > maxPct;
  return (
    <span className={`flex items-start gap-1.5 text-[13px] ${over ? "font-semibold text-accent" : "text-ok"}`}>
      {over ? <TriangleAlert aria-hidden className="mt-0.5 size-3.5 flex-none" /> : <Check aria-hidden className="mt-0.5 size-3.5 flex-none" />}
      {(over ? q.offOwner : q.offOk).replace("{amount}", money(off)).replace("{pct}", String(pct)).replace("{max}", String(maxPct))}
    </span>
  );
}

function ReasonSelect({ value, onChange }: { value: DiscountReason | null; onChange: (reason: DiscountReason) => void }) {
  const { t } = useLanguage();
  const q = t.quote;
  return (
    <label className="flex flex-col gap-1.5 text-sm text-muted">
      {q.why}
      <select className="field text-text" value={value ?? ""} aria-invalid={!value} onChange={(e) => onChange(e.target.value as DiscountReason)}>
        <option value="" disabled>{q.pickReason}</option>
        {DISCOUNT_REASONS.map((key) => <option key={key} value={key}>{q.reasons[key]}</option>)}
      </select>
    </label>
  );
}

function Choice({ name, checked, onChange, label, note }: { name: string; checked: boolean; onChange: () => void; label: string; note: string }) {
  return (
    <label
      className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-200 ${
        checked ? "border-btn bg-soft" : "border-line bg-card hover:border-muted"
      }`}
    >
      <input type="radio" name={name} className="mt-1 size-4 flex-none accent-[var(--btn)]" checked={checked} onChange={onChange} />
      <span className="flex flex-col">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-xs text-muted">{note}</span>
      </span>
    </label>
  );
}

function Stepper({ label, value, min, max, less, more, onChange }: { label: string; value: number; min: number; max: number; less: string; more: string; onChange: (n: number) => void }) {
  const box = "flex size-9 items-center justify-center rounded-lg border border-line disabled:opacity-40";
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="mr-auto text-muted">{label}</span>
      <button type="button" className={box} aria-label={`${less}: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden className="size-4" />
      </button>
      <span className="w-6 text-center font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={box} aria-label={`${more}: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

/** After the client accepts: where the order stands, for the Salesperson, Sale Lead and Owner. */
function StaffOrder({ leadId, refreshKey = 0, isOwner = false }: { leadId: string; refreshKey?: number; isOwner?: boolean }) {
  const { t } = useLanguage();
  const o = t.staffOrder;
  const { order, reload } = useOrder(leadId, true);
  useEffect(() => {
    // A live line arrived (advance received, project started): read the order again.
    if (refreshKey > 0) void reload();
  }, [refreshKey, reload]);
  if (!order) return <p className="py-10 text-center text-muted" role="status">{t.quote.loading}</p>;
  const step = order.status === "started" ? 4 : 2;
  return (
    <div className="flex flex-col gap-4">
      <OrderSteps step={step} />
      <p className="rounded-xl bg-soft px-4 py-3 text-sm">
        {order.status === "started" && !order.pm_name ? o.status.startedNoPm : o.status[order.status].replace("{name}", order.pm_name ?? "")}
      </p>
      {isOwner && order.status === "started" ? <OwnerLead orderId={order.id} leadName={order.pm_name} onChanged={reload} /> : null}
      <p className="flex justify-between text-sm">
        <span className="text-muted">{o.code}</span>
        <b>{order.code}</b>
      </p>
      <p className="flex justify-between text-sm">
        <span className="text-muted">{t.order.total}</span>
        <b className="tabular-nums">{cash(Number(order.total), order.currency)}</b>
      </p>
      <p className="flex justify-between text-sm">
        <span className="text-muted">{t.order.advance.replace("{pct}", String(Number(order.advance_pct)))}</span>
        <b className="tabular-nums">{cash(Number(order.advance_amount), order.currency)}</b>
      </p>
      {order.status === "advance_rejected" && order.payment?.note ? (
        <div className="rounded-xl border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn-text">
          <b className="block">{o.rejected}</b>
          {order.payment.note}
        </div>
      ) : null}
    </div>
  );
}
