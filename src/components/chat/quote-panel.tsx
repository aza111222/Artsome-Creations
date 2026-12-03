"use client";

import { Check, Clock, Minus, Plus, Send, Trash2, TriangleAlert, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ChatBrief } from "@/lib/chat";
import { useLanguage } from "@/lib/i18n";
import {
  DISCOUNT_REASONS,
  QUOTE_COLUMNS,
  checklist,
  deliveryDate,
  linesArg,
  linesFromBrief,
  money,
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
  type SavedQuote,
  type Unit,
} from "@/lib/quote";
import { createClient } from "@/lib/supabase/client";

type Section = "items" | "delivery" | "message";
type Numbers = { rush: number; validDays: number; maxPct: number };
type Loaded = { saved: SavedQuote | null; lines: QuoteLine[]; units: Record<string, Unit>; order: string[]; numbers: Numbers };

const today = () => new Date().toISOString().slice(0, 10);

/** Salesperson's quote, as a short checklist. Numbers always come from the database (preview_quote). */
export function QuotePanel({ leadId, brief, leadOpen }: { leadId: string; brief: ChatBrief | null; leadOpen: boolean }) {
  const { t } = useLanguage();
  const q = t.quote;
  const [loaded, setLoaded] = useState<Loaded | "loading" | "error">("loading");

  const load = useCallback(async () => {
    const supabase = createClient();
    const [quote, types, nums] = await Promise.all([
      supabase.from("quotes").select(QUOTE_COLUMNS).eq("lead_id", leadId).neq("status", "superseded").order("version", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("service_types").select("key, unit").eq("is_active", true).order("sort"),
      supabase.from("studio_numbers").select("key, value"),
    ]);
    if (quote.error || types.error || nums.error) return setLoaded("error");
    const saved = (quote.data as SavedQuote | null) ?? null;
    let lines: QuoteLine[] = [];
    if (saved) {
      const { data, error } = await supabase.from("quote_lines").select("service_key, qty, unit_price, default_price").eq("quote_id", saved.id).order("sort");
      if (error) return setLoaded("error");
      lines = (data ?? []).map((l) => ({
        service: l.service_key,
        qty: Number(l.qty),
        price: Number(l.unit_price) === Number(l.default_price) ? null : Number(l.unit_price),
      }));
    }
    const units = Object.fromEntries((types.data ?? []).map((r) => [r.key, r.unit as Unit]));
    const value = (key: string, fallback: number) => Number((nums.data ?? []).find((r) => r.key === key)?.value ?? fallback);
    setLoaded({
      saved,
      lines,
      units,
      order: (types.data ?? []).map((r) => r.key),
      numbers: { rush: value("rush_fee_pct", 0), validDays: value("quote_valid_days", 3), maxPct: value("max_discount_pct", 0) },
    });
  }, [leadId]);

  useEffect(() => {
    // Loading from the database is the effect's job; state is set when the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, brief?.status]);

  if (loaded === "loading") return <p className="py-10 text-center text-muted" role="status">{q.loading}</p>;
  if (loaded === "error")
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center text-muted">
        {q.loadError}
        <button type="button" className="btn-ghost" onClick={() => void load()}>{t.chat.retry}</button>
      </div>
    );
  return <QuoteBody key={`${loaded.saved?.id ?? "new"}-${loaded.saved?.status ?? ""}`} leadId={leadId} brief={brief} leadOpen={leadOpen} data={loaded} reload={load} />;
}

function QuoteBody({ leadId, brief, leadOpen, data, reload }: { leadId: string; brief: ChatBrief | null; leadOpen: boolean; data: Loaded; reload: () => Promise<void> }) {
  const { t } = useLanguage();
  const q = t.quote;
  const { saved, units, numbers } = data;
  const briefConfirmed = brief?.status === "confirmed";
  const name = (key: string) => t.brief.services[key as keyof typeof t.brief.services]?.name ?? key;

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

  const alert = error ? (
    <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
      <TriangleAlert aria-hidden className="size-4 flex-none" />
      {q.errors[error]}
    </p>
  ) : null;

  // Waiting for the Sale Lead, or already with the client.
  if (saved?.status === "needs_approval" || (saved?.status === "sent" && !revising) || (!leadOpen && saved)) {
    const waiting = saved.status === "needs_approval";
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5 rounded-xl bg-soft p-4">
          <span className="flex items-center gap-2 font-semibold">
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
        {waiting ? <Total label={q.total} value={money(Number(saved.client_total))} /> : null}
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
  const firstOpen: Section | null = !ticks.brief ? null : !ticks.items ? "items" : !ticks.delivery ? "delivery" : null;
  const open = expanded === "auto" ? firstOpen : expanded;
  const toggle = (section: Section) => setExpanded(open === section ? null : section);
  const rushTotal = shown ? round2(shown.final_total * (1 + numbers.rush / 100)) : 0;

  return (
    <div className="flex flex-col gap-4">
      {saved?.status === "rejected" && saved.decision_note ? (
        <div className="rounded-xl bg-soft p-3 text-sm">
          {q.rejected}
          <span className="mt-0.5 block font-semibold">{saved.decision_note}</span>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <span className="flex items-center text-sm text-muted">
          {left === 0 ? q.ready : left === 1 ? q.leftOne : q.leftMany.replace("{n}", String(left))}
          {draft !== "idle" ? <span className="ml-auto" role="status">{draft === "saving" ? q.saving : q.saved}</span> : null}
        </span>
        <p className="font-semibold">
          <span className="text-accent">{q.next}</span> {nextText}
        </p>
      </div>

      <ol className="flex flex-col">
        <Item done={ticks.brief} title={q.brief} sub={briefConfirmed ? q.briefDone : q.briefWait} />

        <Item
          done={ticks.items}
          disabled={!briefConfirmed}
          title={q.items}
          sub={
            shown
              ? (shown.discount > 0 || shown.lines_total !== shown.default_total ? q.itemsChanged : q.itemsNormal)
                  .replace("{n}", String(lines.length))
                  .replace("{total}", money(shown.final_total))
              : undefined
          }
          action={briefConfirmed ? { label: open === "items" ? q.close : q.open, expanded: open === "items", onClick: () => toggle("items") } : undefined}
        >
          {open === "items" && editable ? (
            <Items
              lines={lines}
              preview={shown}
              units={units}
              order={data.order}
              name={name}
              budget={brief?.budget_usd != null ? Number(brief.budget_usd) : null}
              target={target}
              reason={reason}
              maxPct={numbers.maxPct}
              below={below}
              onLines={changeLines}
              onTarget={(total, why) => {
                touch();
                setTarget(total);
                setReason(why);
              }}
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
          done={ticks.delivery}
          disabled={!briefConfirmed}
          title={q.delivery}
          sub={briefConfirmed && deadline ? (rush ? q.withRush : "{date}").replace("{date}", shortDate(deadline)).replace("{pct}", String(numbers.rush)) : undefined}
          action={briefConfirmed ? { label: open === "delivery" ? q.close : q.open, expanded: open === "delivery", onClick: () => toggle("delivery") } : undefined}
        >
          {open === "delivery" && editable ? (
            <div className="flex flex-col gap-3">
              {wanted && wanted >= day ? (
                <p className="flex flex-col text-sm">
                  <span>{q.wants.replace("{date}", shortDate(wanted))}</span>
                  {earliest ? <span>{soon ? q.canBy.replace("{date}", shortDate(earliest)) : q.onTime}</span> : null}
                </p>
              ) : (
                <p className="flex flex-col text-sm">
                  <span>{q.noWanted}</span>
                  {earliest ? <span>{q.canBy.replace("{date}", shortDate(earliest))}</span> : null}
                </p>
              )}
              {soon && earliest && wanted ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-semibold">{q.offerQ}</legend>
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
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                  {q.sooner}
                  <input
                    type="date"
                    className="field font-normal"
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
          done={note.trim() !== ""}
          optional
          disabled={!briefConfirmed}
          title={q.message}
          sub={note.trim() ? note.trim() : q.messageHint}
          action={briefConfirmed ? { label: open === "message" ? q.close : q.open, expanded: open === "message", onClick: () => toggle("message") } : undefined}
        >
          {open === "message" && editable ? (
            <label className="flex flex-col gap-1.5">
              <span className="sr-only">{q.message}</span>
              <textarea
                className="field min-h-24 py-2.5"
                maxLength={1000}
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
        {shown ? (
          <Total
            label={q.total}
            value={money(shown.client_total)}
            hint={q.validFor.replace("{n}", String(revisions)).replace("{days}", String(numbers.validDays))}
          />
        ) : null}
        {alert}
        <button type="button" className="btn disabled:opacity-60" disabled={!editable || left > 0 || busy !== null || !shown} onClick={() => void send()}>
          <Send aria-hidden className="size-4" />
          {busy === "send" ? q.sending : approval ? q.sendApproval : q.send}
        </button>
        <span className="text-center text-sm text-muted">{left > 0 ? q.sendHint : approval ? q.approvalHint : null}</span>
      </div>
    </div>
  );
}

/** One checklist row. Tick = done, empty ring = still to do. */
function Item({
  done,
  optional,
  disabled,
  title,
  sub,
  action,
  children,
}: {
  done: boolean;
  optional?: boolean;
  disabled?: boolean;
  title: string;
  sub?: string;
  action?: { label: string; expanded: boolean; onClick: () => void };
  children?: ReactNode;
}) {
  const doneLabel = useLanguage().t.quote.done;
  return (
    <li className={`flex gap-3 border-t border-line py-3 first:border-t-0 ${disabled ? "opacity-55" : ""}`}>
      <span
        aria-hidden
        className={`mt-0.5 flex size-5 flex-none items-center justify-center rounded-full border-[1.5px] ${
          done ? "border-btn bg-btn text-on" : optional ? "border-dashed border-line" : "border-line"
        }`}
      >
        {done ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-start gap-2">
            <span className="min-w-0 flex-1 font-semibold">
              {title}
              {done ? <span className="sr-only">, {doneLabel}</span> : null}
            </span>
            {action ? (
              <button type="button" className="-my-2 min-h-9 flex-none text-sm font-semibold text-accent" onClick={action.onClick} aria-expanded={action.expanded}>
                {action.label}
              </button>
            ) : null}
          </div>
          {sub ? <span className="line-clamp-2 text-sm text-muted">{sub}</span> : null}
        </div>
        {children}
      </div>
    </li>
  );
}

function Items(props: {
  lines: QuoteLine[];
  preview: Preview | null;
  units: Record<string, Unit>;
  order: string[];
  name: (key: string) => string;
  budget: number | null;
  target: number | null;
  reason: DiscountReason | null;
  maxPct: number;
  below: string | null;
  onLines: (lines: QuoteLine[]) => void;
  onTarget: (total: number, reason: DiscountReason) => void;
  onReason: (reason: DiscountReason) => void;
  onRemoveDiscount: () => void;
}) {
  const { t } = useLanguage();
  const q = t.quote;
  const { lines, preview, units, name } = props;
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [tool, setTool] = useState<"match" | "smaller" | null>(null);
  const unitWord = (service: string, n: number) => (n === 1 ? q.unitOne : q.unit)[units[service] ?? "each"];
  const priceOf = (i: number) => lines[i].price ?? preview?.lines[i]?.default ?? 0;
  const free = props.order.filter((key) => !lines.some((l) => l.service === key));
  const ideas = useMemo(() => smallerIdeas(preview, props.budget), [preview, props.budget]);
  const gap = preview && props.budget !== null ? round2(preview.final_total - props.budget) : 0;

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-1.5">
        {lines.map((line, i) => (
          <li key={line.service} className="rounded-xl bg-soft">
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left"
              aria-expanded={editing === i}
              onClick={() => setEditing(editing === i ? null : i)}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{name(line.service)}</span>
                <span className="text-sm text-muted">
                  {line.qty} {unitWord(line.service, line.qty)}
                </span>
              </span>
              <span className="text-sm font-semibold tabular-nums">{money(round2(line.qty * priceOf(i)))}</span>
            </button>
            {editing === i ? (
              <LineEditor
                line={line}
                unit={units[line.service] ?? "each"}
                normal={preview?.lines[i]?.default ?? null}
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
            ) : null}
          </li>
        ))}
      </ul>
      <span className="text-sm text-muted">{q.tapHint}</span>

      {adding ? (
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          {q.pickService}
          <select
            className="field font-normal"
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
      ) : free.length > 0 && lines.length < 20 ? (
        <button type="button" className="inline-flex min-h-9 items-center gap-1.5 self-start text-sm font-semibold text-accent" onClick={() => setAdding(true)}>
          <Plus aria-hidden className="size-4" />
          {q.addItem}
        </button>
      ) : null}

      {preview && preview.discount > 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line p-3 text-sm">
          <span>
            {(preview.over_max ? q.offOwner : q.offOk)
              .replace("{amount}", money(preview.discount))
              .replace("{pct}", String(preview.discount_pct))
              .replace("{max}", String(props.maxPct))}
          </span>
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

      {preview && props.budget !== null && gap > 0 ? (
        <div className="flex flex-col gap-2.5 rounded-xl border border-warn-line bg-warn-soft p-3 text-sm">
          <div className="flex flex-col">
            <b>{q.budget.replace("{amount}", money(props.budget))}</b>
            <span className="text-warn-text">{q.budgetGap.replace("{amount}", money(gap))}</span>
          </div>
          <div className="flex gap-2">
            {(["match", "smaller"] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-expanded={tool === key}
                className={`min-h-10 flex-1 rounded-lg border px-2 font-semibold ${tool === key ? "border-warn-text bg-card" : "border-warn-line bg-card/60"}`}
                onClick={() => setTool(tool === key ? null : key)}
              >
                {key === "match" ? q.matchBudget : q.makeSmaller}
              </button>
            ))}
          </div>
          {tool === "match" ? (
            <MatchBudget
              budget={props.budget}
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
            ideas.length === 0 ? (
              <span>{q.noIdeas}</span>
            ) : (
              <div className="flex flex-col gap-2">
                <b>{q.ideasTitle.replace("{amount}", money(props.budget))}</b>
                {ideas.map((idea) => (
                  <div key={idea.service} className="flex items-center gap-2 rounded-lg bg-card px-3 py-2">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span>
                        {q.idea
                          .replace("{to}", String(idea.to))
                          .replace("{unit}", unitWord(idea.service, idea.to))
                          .replace("{service}", name(idea.service).toLowerCase())
                          .replace("{from}", String(idea.from))}
                      </span>
                      <span className="text-muted">{q.ideaNote.replace("{total}", money(idea.total))}</span>
                    </span>
                    <button
                      type="button"
                      className="min-h-9 flex-none font-semibold text-accent"
                      onClick={() => {
                        props.onLines(lines.map((l, j) => (j === idea.index ? { ...l, qty: idea.to } : l)));
                        setTool(null);
                      }}
                    >
                      {q.useThis}
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : null}
        </div>
      ) : null}

      {preview ? (
        <dl className="flex flex-col gap-1 text-sm">
          {preview.discount > 0 ? (
            <div className="flex justify-between text-muted">
              <dt>{q.discount.replace("{pct}", String(preview.discount_pct))}</dt>
              <dd className="tabular-nums">−{money(preview.discount)}</dd>
            </div>
          ) : null}
          {preview.rush_amount > 0 ? (
            <div className="flex justify-between text-muted">
              <dt>{q.rushFee.replace("{pct}", String(preview.rush_pct))}</dt>
              <dd className="tabular-nums">+{money(preview.rush_amount)}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </div>
  );
}

function LineEditor({ line, unit, normal, onDone, onRemove }: { line: QuoteLine; unit: Unit; normal: number | null; onDone: (line: QuoteLine) => void; onRemove?: () => void }) {
  const { t } = useLanguage();
  const q = t.quote;
  const [qty, setQty] = useState(String(line.qty));
  const [price, setPrice] = useState(String(line.price ?? normal ?? ""));
  const [bad, setBad] = useState(false);
  const n = parseQty(qty);

  return (
    <form
      className="flex flex-col gap-3 border-t border-line/70 px-3 pt-3 pb-3"
      onSubmit={(event) => {
        event.preventDefault();
        const nq = parseQty(qty);
        const np = parsePrice(price);
        if (nq === null || np === null) return setBad(true);
        onDone({ ...line, qty: nq, price: normal !== null && np === normal ? null : np });
      }}
    >
      <div className="flex flex-col gap-1.5 text-sm font-semibold">
        <span id={`qty-${line.service}`}>{q.qtyLabel[unit]}</span>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost !min-h-11 bg-card" aria-label={q.less} disabled={n === null || n <= 1} onClick={() => n && setQty(String(n - 1))}>
            <Minus aria-hidden className="size-4" />
          </button>
          <input
            className="field w-20 bg-card text-center font-normal tabular-nums"
            inputMode="numeric"
            aria-labelledby={`qty-${line.service}`}
            aria-invalid={bad && n === null}
            value={qty}
            onChange={(e) => {
              setQty(e.target.value);
              setBad(false);
            }}
          />
          <button type="button" className="btn-ghost !min-h-11 bg-card" aria-label={q.more} onClick={() => setQty(String((n ?? 0) + 1))}>
            <Plus aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {q.priceEach}
        <input
          className="field bg-card font-normal tabular-nums"
          inputMode="decimal"
          aria-invalid={bad && parsePrice(price) === null}
          value={price}
          onChange={(e) => {
            setPrice(e.target.value);
            setBad(false);
          }}
        />
        {normal !== null ? <span className="font-normal text-muted">{q.normalPrice.replace("{price}", money(normal))}</span> : null}
      </label>
      {bad ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="size-4 flex-none" />
          {q.badNumber}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <button type="submit" className="btn btn-compact">{q.done}</button>
        {onRemove ? (
          <button type="button" className="btn-icon ml-auto text-muted" aria-label={q.remove} title={q.remove} onClick={onRemove}>
            <Trash2 aria-hidden className="size-4" />
          </button>
        ) : null}
      </div>
    </form>
  );
}

function MatchBudget({ budget, defaultTotal, maxPct, reason, onApply }: { budget: number; defaultTotal: number; maxPct: number; reason: DiscountReason | null; onApply: (total: number, why: DiscountReason) => void }) {
  const { t } = useLanguage();
  const q = t.quote;
  const [total, setTotal] = useState(String(budget));
  const [why, setWhy] = useState<DiscountReason | null>(reason ?? "client_budget");
  const n = parsePrice(total);
  const off = n !== null && n > 0 ? round2(defaultTotal - n) : null;
  const pct = off !== null && defaultTotal > 0 ? round2((off * 100) / defaultTotal) : 0;

  return (
    <div className="flex flex-col gap-2.5 rounded-lg bg-card p-3">
      <label className="flex flex-col gap-1.5 font-semibold">
        {q.targetLabel}
        <input className="field font-normal tabular-nums" inputMode="decimal" value={total} aria-invalid={n === null || n <= 0} onChange={(e) => setTotal(e.target.value)} />
      </label>
      <ReasonSelect value={why} onChange={setWhy} />
      {off !== null && off > 0 ? (
        <span className={pct > maxPct ? "font-semibold text-accent" : "text-muted"}>
          {(pct > maxPct ? q.offOwner : q.offOk).replace("{amount}", money(off)).replace("{pct}", String(pct)).replace("{max}", String(maxPct))}
        </span>
      ) : null}
      <button type="button" className="btn btn-compact disabled:opacity-60" disabled={n === null || n <= 0 || !why} onClick={() => n && why && onApply(n, why)}>
        {q.apply}
      </button>
    </div>
  );
}

function ReasonSelect({ value, onChange }: { value: DiscountReason | null; onChange: (reason: DiscountReason) => void }) {
  const { t } = useLanguage();
  const q = t.quote;
  return (
    <label className="flex flex-col gap-1.5 font-semibold">
      {q.why}
      <select className="field bg-card font-normal" value={value ?? ""} aria-invalid={!value} onChange={(e) => onChange(e.target.value as DiscountReason)}>
        <option value="" disabled>{q.pickReason}</option>
        {DISCOUNT_REASONS.map((key) => <option key={key} value={key}>{q.reasons[key]}</option>)}
      </select>
    </label>
  );
}

function Choice({ name, checked, onChange, label, note }: { name: string; checked: boolean; onChange: () => void; label: string; note: string }) {
  return (
    <label className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors ${checked ? "border-btn bg-soft" : "border-line"}`}>
      <input type="radio" name={name} className="mt-1 size-4 flex-none accent-[var(--btn)]" checked={checked} onChange={onChange} />
      <span className="flex flex-col">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-sm text-muted">{note}</span>
      </span>
    </label>
  );
}

function Stepper({ label, value, min, max, less, more, onChange }: { label: string; value: number; min: number; max: number; less: string; more: string; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="mr-auto font-semibold">{label}</span>
      <button type="button" className="btn-ghost !min-h-10 !min-w-10 !px-0" aria-label={`${less}: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus aria-hidden className="size-4" />
      </button>
      <span className="w-6 text-center font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className="btn-ghost !min-h-10 !min-w-10 !px-0" aria-label={`${more}: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

function Total({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col border-t border-line pt-3">
      <div className="flex items-baseline justify-between">
        <span className="font-semibold">{label}</span>
        <span className="font-display text-xl font-semibold tabular-nums">{value}</span>
      </div>
      {hint ? <span className="text-sm text-muted">{hint}</span> : null}
    </div>
  );
}
