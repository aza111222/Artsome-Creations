"use client";

import { SlideGroup } from "@/lib/motion";
import { Check, LayoutGrid, List, PanelRightClose, Plus, Search, TriangleAlert, Clock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useCompactMenu } from "@/components/shell/shell-layout";
import {
  TABS,
  actionError,
  belowEstimate,
  countTab,
  daysIn,
  filterLeads,
  inOrigin,
  inTab,
  originOf,
  ORIGINS,
  isUrgent,
  money,
  nextStep,
  range,
  shortDate,
  sortLeads,
  type Lead,
  type Origin,
  type Stage,
  type Tab,
} from "@/lib/leads";
import { NewLeadPanel } from "@/components/leads/new-lead-panel";
import { RegionBox } from "@/components/chat/region-box";
import { useLanguage } from "@/lib/i18n";
import { PREFERENCE_KEYS, usePreference, writePreference } from "@/lib/preferences";
import { createClient } from "@/lib/supabase/client";
import { useServiceName } from "@/lib/services";

const LOCALE = "en-GB";

// The clock is read in the browser only (null on the server), so server and screen never disagree.
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;
const subscribeMinute = (notify: () => void) => {
  const timer = setInterval(notify, 60_000);
  return () => clearInterval(timer);
};
const STAGE_DOT: Record<Stage, string> = {
  new: "bg-[currentColor]",
  contacted: "bg-muted",
  interested: "bg-btn",
  invited: "bg-[#d89a00]",
  won: "bg-[#1d6b47]",
  lost: "border border-muted",
};

/** Salesperson and Sale Lead: everyone who asked for work, most urgent first. No dragging. */
export function LeadsPage({ leads: loaded }: { leads: Lead[] | null }) {
  const user = useCurrentUser();
  const router = useRouter();
  const { t } = useLanguage();
  const l = t.leads;
  // Changes made on this screen sit on top of what the server sent, so a refresh replaces both cleanly.
  const [edits, setEdits] = useState<Record<string, Partial<Lead>>>({});
  // Only the Sale Lead decides quotes; for a Salesperson a waiting quote is not their next step.
  const decides = user.role === "sales_lead";
  const leads = useMemo(
    () => loaded && loaded.map((lead) => ({ ...lead, ...edits[lead.id], approval: decides && lead.approval })),
    [loaded, edits, decides],
  );
  const [tab, setTab] = useState<Tab>("needs_me");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [origin, setOrigin] = useState<Origin>("all");
  const now = useSyncExternalStore(subscribeMinute, minuteNow, () => null);
  const view = usePreference(PREFERENCE_KEYS.leadsView) === "cards" ? "cards" : "list";
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (user.role !== "salesperson" && user.role !== "sales_lead") router.replace("/dashboard");
  }, [user.role, router]);
  useCompactMenu(openId !== null || adding);

  const open = leads?.find((lead) => lead.id === openId) ?? null;
  const visible = useMemo(
    () => (leads && now !== null ? sortLeads(filterLeads(leads.filter((lead) => inTab(lead, tab, now) && inOrigin(lead, origin)), query), now) : []),
    [leads, tab, query, origin, now],
  );

  if (user.role !== "salesperson" && user.role !== "sales_lead") return null;
  if (leads === null) {
    return (
      <div role="alert" className="mx-auto flex max-w-sm flex-col items-center gap-3 py-16 text-center">
        <TriangleAlert aria-hidden className="size-8 text-accent" />
        <p>{l.loadError}</p>
        <button type="button" className="btn btn-compact" onClick={() => router.refresh()}>{l.retry}</button>
      </div>
    );
  }
  if (now === null) return null;

  const select = (lead: Lead, element: HTMLElement) => {
    opener.current = element;
    setAdding(false);
    setOpenId(lead.id);
  };
  const close = () => {
    setOpenId(null);
    requestAnimationFrame(() => opener.current?.focus());
  };
  const patch = (id: string, changes: Partial<Lead>) => setEdits((current) => ({ ...current, [id]: { ...current[id], ...changes } }));
  const empty = query.trim() ? l.empty.search : tab === "needs_me" ? l.empty.needs_me : tab === "all" ? l.empty.all : l.empty.other;

  return (
    <div className="flex h-full gap-6">
      <div className={`flex min-w-0 flex-1 flex-col gap-4 ${open || adding ? "max-md:hidden" : ""}`}>
        {/* Same toolbar as Services and Tasks: search and chips on the left, actions on the right. */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-0 max-w-xs flex-1 max-sm:max-w-none max-sm:basis-full">
            <span className="sr-only">{l.search}</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input className="field w-full !pl-9" type="search" value={query} placeholder={l.search} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div role="group" aria-label={l.originLabel} className="flex flex-wrap gap-2">
            {ORIGINS.map((key) => {
              const on = origin === key;
              const count = leads.filter((lead) => inTab(lead, tab, now) && inOrigin(lead, key)).length;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setOrigin(key)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${on ? "bg-text text-card" : "bg-inset text-muted hover:text-text"}`}
                >
                  {l.origins[key]}
                  <span className="font-normal tabular-nums opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
          <span className="flex-1" />
          <SlideGroup kind="pill" active={view} role="group" aria-label={l.view} className="inline-flex rounded-[10px] bg-line/50 p-[3px]">
            {(["cards", "list"] as const).map((name) => {
              const Icon = name === "cards" ? LayoutGrid : List;
              const on = view === name;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => writePreference(PREFERENCE_KEYS.leadsView, name)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm ${on ? "bg-card font-semibold shadow-sm" : "text-muted"}`}
                >
                  <Icon aria-hidden className="size-4" />
                  {l[name]}
                </button>
              );
            })}
          </SlideGroup>
          <button type="button" className="btn btn-compact" onClick={() => { setOpenId(null); setAdding(true); }}>
            <Plus aria-hidden className="size-4" />
            {l.newLead.button}
          </button>
        </div>

        <div role="tablist" aria-label={l.tabsLabel} className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
              className={`-mb-px min-h-11 flex-none border-b-2 px-3 whitespace-nowrap ${tab === name ? "border-btn font-bold" : "border-transparent text-muted"}`}
            >
              {l.tabs[name]} <span className="font-medium text-muted">{countTab(leads, name, now)}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto pb-4">
          {visible.length === 0 ? (
            <div className="flex flex-col items-center gap-1 py-16 text-center">
              <p className="font-semibold">{empty[0]}</p>
              <p className="text-muted">{empty[1]}</p>
            </div>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted">{l.sortNote}</p>
              {view === "list" ? (
                <ListView leads={visible} now={now} openId={openId} onSelect={select} narrow={open !== null || adding} />
              ) : (
                <CardsView leads={visible} now={now} openId={openId} onSelect={select} />
              )}
            </>
          )}
        </div>
      </div>

      {adding ? (
        <NewLeadPanel
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            setTab("all");
            router.refresh();
          }}
        />
      ) : null}
      {open && !adding ? <Drawer key={open.id} lead={open} now={now} onClose={close} onChange={patch} /> : null}
    </div>
  );
}

type ViewProps = { leads: Lead[]; now: number; openId: string | null; onSelect: (lead: Lead, element: HTMLElement) => void };

/** Small pill: did the team add this lead, or did the client come by themselves. */
function OriginTag({ lead }: { lead: Lead }) {
  const { t } = useLanguage();
  const team = originOf(lead) === "team";
  return (
    <span className={`mr-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${team ? "bg-inset text-muted" : "bg-soft text-accent"}`}>
      {t.leads.originTag[originOf(lead)]}
    </span>
  );
}

function Avatar({ name, size }: { name: string; size: number }) {
  return (
    <span aria-hidden style={{ width: size, height: size }} className="flex flex-none items-center justify-center rounded-full bg-soft font-bold text-accent">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function StageLabel({ stage }: { stage: Stage }) {
  const { t } = useLanguage();
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className={`size-2 flex-none rounded-full ${STAGE_DOT[stage]}`} />
      {t.leads.tabs[stage]}
    </span>
  );
}

function useServiceNames() {
  const name = useServiceName();
  return (lead: Lead) => (lead.brief?.services ?? []).map(name).join(", ");
}

function NextStepText({ lead, now }: { lead: Lead; now: number }) {
  const { t } = useLanguage();
  const l = t.leads;
  const step = nextStep(lead, now);
  if (step.kind === "none") return <span className="text-muted">-</span>;
  const text =
    step.kind === "approval" ? (lead.region_request ? l.rateRequest : l.approval)
    : step.kind === "reply" ? l.replyIn.replace("{n}", String(step.hours))
    : step.kind === "late" ? l.late
    : step.note ? l.followNote.replace("{note}", step.note).replace("{date}", shortDate(step.when, LOCALE))
    : l.follow.replace("{date}", shortDate(step.when, LOCALE));
  return isUrgent(step) ? (
    <span className="inline-flex items-center gap-1.5 font-semibold text-accent">
      <Clock aria-hidden className="size-4 flex-none" />
      {text}
    </span>
  ) : (
    <span className="text-muted">{text}</span>
  );
}

function Money({ lead }: { lead: Lead }) {
  const { t } = useLanguage();
  const l = t.leads;
  const b = lead.brief;
  const est = b ? range(b.estimate_low, b.estimate_high, lead.currency) : null;
  return (
    <span className="flex flex-col">
      <span className="flex flex-wrap items-center gap-x-2">
        {b?.budget_usd ? <b>{money(b.budget_usd, lead.currency)}</b> : <span className="text-muted">{l.noBudget}</span>}
        {belowEstimate(lead) ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8a5a00] dark:text-[#e0b04a]">
            <span aria-hidden className="size-1.5 rounded-full bg-[#d89a00]" />
            {l.below}
          </span>
        ) : null}
      </span>
      {est ? <span className="text-sm text-muted">{l.estimate.replace("{range}", est)}</span> : null}
    </span>
  );
}

function inStage(lead: Lead, now: number, text: string, today: string) {
  const days = daysIn(lead, now);
  return days === 0 ? today : text.replace("{n}", String(days));
}

const GRID = "md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.3fr)_120px_minmax(0,1.1fr)_minmax(0,1.2fr)_90px] md:items-center md:gap-3";
// With the side panel open there is less room, so the two least needed columns step aside.
const GRID_NARROW = "md:grid md:grid-cols-[minmax(0,1.4fr)_110px_minmax(0,1.1fr)_minmax(0,1.2fr)] md:items-center md:gap-3";

function ListView({ leads, now, openId, onSelect, narrow }: ViewProps & { narrow: boolean }) {
  const grid = narrow ? GRID_NARROW : GRID;
  const hide = narrow ? "md:hidden" : "";
  const { t } = useLanguage();
  const l = t.leads;
  const names = useServiceNames();
  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-card">
      <div aria-hidden className={`hidden min-h-9 px-4 text-sm font-semibold text-muted ${grid}`}>
        <span>{l.columns.person}</span>
        <span className={hide}>{l.columns.asked}</span>
        <span>{l.columns.stage}</span>
        <span>{l.columns.budget}</span>
        <span>{l.columns.next}</span>
        <span className={`text-right ${hide}`}>{l.columns.inStage}</span>
      </div>
      <ul>
        {leads.map((lead) => (
          <li key={lead.id} className="border-t border-line first:border-t-0">
            <button
              type="button"
              aria-current={openId === lead.id}
              onClick={(event) => onSelect(lead, event.currentTarget)}
              className={`flex min-h-16 w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-soft md:py-0 ${grid} ${openId === lead.id ? "bg-soft" : ""}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={lead.contact_name} size={34} />
                <span className="min-w-0">
                  <b className="block truncate">{lead.contact_name}</b>
                  <span className="text-sm text-muted"><OriginTag lead={lead} /> {lead.lead_source ? l.leadSources[lead.lead_source] : l.sourceNames[lead.source]}</span>
                </span>
              </span>
              <span className={`truncate text-muted ${hide}`}>{names(lead) || "-"}</span>
              <StageLabel stage={lead.stage} />
              <Money lead={lead} />
              <NextStepText lead={lead} now={now} />
              <span className={`text-sm text-muted md:text-right ${hide}`}>{inStage(lead, now, l.daysIn, l.today)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CardsView({ leads, now, openId, onSelect }: ViewProps) {
  const { t } = useLanguage();
  const l = t.leads;
  const names = useServiceNames();
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {leads.map((lead) => (
        <li key={lead.id}>
          <button
            type="button"
            aria-current={openId === lead.id}
            onClick={(event) => onSelect(lead, event.currentTarget)}
            className={`flex h-full w-full flex-col gap-2.5 rounded-[14px] border bg-card p-4 text-left transition-colors hover:bg-soft ${openId === lead.id ? "border-btn" : "border-line"}`}
          >
            <span className="flex items-center gap-3">
              <Avatar name={lead.contact_name} size={40} />
              <span className="mr-auto min-w-0">
                <b className="block truncate text-base">{lead.contact_name}</b>
                <span className="text-sm text-muted"><OriginTag lead={lead} /> {lead.lead_source ? l.leadSources[lead.lead_source] : l.sourceNames[lead.source]}</span>
              </span>
              <span className="text-sm"><StageLabel stage={lead.stage} /></span>
            </span>
            <span className="text-muted">{names(lead) || "-"}</span>
            <Money lead={lead} />
            <span className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2.5">
              <NextStepText lead={lead} now={now} />
              <span className="text-sm text-muted">{inStage(lead, now, l.daysIn, l.today)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

type DrawerProps = { lead: Lead; now: number; onClose: () => void; onChange: (id: string, changes: Partial<Lead>) => void };

function Drawer({ lead, now, onClose, onChange }: DrawerProps) {
  const { t } = useLanguage();
  const l = t.leads;
  const d = l.drawer;
  const names = useServiceNames();
  const heading = useRef<HTMLHeadingElement>(null);
  const closed = lead.stage === "won" || lead.stage === "lost";
  const [date, setDate] = useState(lead.next_step_at?.slice(0, 10) ?? "");
  const [note, setNote] = useState(lead.next_step ?? "");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState<"follow" | "lost" | null>(null);
  const [error, setError] = useState<keyof typeof l.errors | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const b = lead.brief;

  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function run(kind: "follow" | "lost", call: () => PromiseLike<{ error: { code?: string; message?: string } | null }>, done: () => void) {
    if (busy) return;
    if (!navigator.onLine) return setError("offline");
    setBusy(kind);
    setError(null);
    try {
      const { error: failed } = await call();
      if (failed) setError(actionError(failed));
      else done();
    } catch {
      setError(navigator.onLine ? "unknown" : "offline");
    }
    setBusy(null);
  }

  const saveFollowUp = (event: FormEvent) => {
    event.preventDefault();
    if (!date) return setError("followUp");
    void run("follow", () => createClient().rpc("save_follow_up", { p_lead: lead.id, p_when: date, p_note: note.trim() }), () => {
      onChange(lead.id, { next_step_at: `${date}T00:00:00.000Z`, next_step: note.trim() || null });
      setSaved(true);
    });
  };
  const markLost = (event: FormEvent) => {
    event.preventDefault();
    void run("lost", () => createClient().rpc("mark_lead_lost", { p_lead: lead.id, p_reason: reason.trim() }), () => {
      onChange(lead.id, { stage: "lost", stage_changed_at: new Date().toISOString(), lost_reason: reason.trim() || null, next_step: null, next_step_at: null });
      setAsking(false);
    });
  };

  return (
    <aside aria-label={d.label} className="enter flex w-full flex-none flex-col gap-4 overflow-y-auto max-md:fixed max-md:inset-0 max-md:z-20 max-md:bg-card max-md:p-4 md:w-[380px] md:rounded-[14px] md:border md:border-line md:bg-card md:p-5">
      <div className="flex items-center gap-3">
        <Avatar name={lead.contact_name} size={44} />
        <div className="mr-auto min-w-0">
          <h2 ref={heading} tabIndex={-1} className="truncate text-xl outline-none">{lead.contact_name}</h2>
          <p className="truncate text-sm text-muted">{[lead.contact_email, lead.contact_phone].filter(Boolean).join(" · ")}</p>
        </div>
        <button type="button" className="btn-icon" onClick={onClose} aria-label={d.collapse} title={d.collapse}>
          <PanelRightClose aria-hidden className="size-5" />
        </button>
      </div>

      {lead.stage === "lost" ? (
        <p className="rounded-xl bg-soft p-3 font-semibold">{lead.lost_reason ? d.lostBanner.replace("{reason}", lead.lost_reason) : d.lostPlain}</p>
      ) : lead.stage === "won" ? (
        <p className="rounded-xl bg-soft p-3 font-semibold">{d.won}</p>
      ) : (
        <p className="flex items-center gap-2.5 rounded-xl bg-soft p-3 font-semibold"><NextStepText lead={lead} now={now} /></p>
      )}

      <Section title={d.stage}>
        <span className="flex flex-wrap items-center gap-2">
          <StageLabel stage={lead.stage} />
          <span className="text-muted">· {d.since.replace("{when}", shortDate(lead.stage_changed_at, LOCALE))}</span>
        </span>
      </Section>

      <RegionBox
        leadId={lead.id}
        region={{ currency: lead.currency ?? "USD", region_request: lead.region_request ?? null, region_request_note: lead.region_request_note ?? null, region_decision_note: lead.region_decision_note ?? null }}
        onChanged={() => window.location.reload()}
      />

      {lead.lead_source ? (
        <Section title={l.newLead.sourceLabel}>
          <span>{l.leadSources[lead.lead_source]}</span>
          {lead.lead_note ? <span className="text-muted">{lead.lead_note}</span> : null}
        </Section>
      ) : null}

      <Section title={d.brief}>
        {b ? (
          <>
            <span>{b.project_name}</span>
            <span className="text-muted">
              {[names(lead), b.length_seconds ? `${b.length_seconds} s` : null, b.wanted_by ? shortDate(b.wanted_by, LOCALE) : null].filter(Boolean).join(" · ")}
            </span>
          </>
        ) : (
          <span className="text-muted">{d.noBrief}</span>
        )}
      </Section>

      {b ? (
        <Section title={d.budget}>
          <span>
            {b.budget_usd ? d.clientBudget.replace("{cur}", lead.currency === "PKR" ? "Rs" : "USD").replace("{n}", b.budget_usd.toLocaleString("en-US")) : l.noBudget}
            {range(b.estimate_low, b.estimate_high, lead.currency) ? ` · ${l.estimate.replace("{range}", range(b.estimate_low, b.estimate_high, lead.currency)!)}` : ""}
          </span>
          {belowEstimate(lead) ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#8a5a00] dark:text-[#e0b04a]">
              <span aria-hidden className="size-1.5 rounded-full bg-[#d89a00]" />
              {l.belowLong}
            </span>
          ) : null}
        </Section>
      ) : null}

      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
          <TriangleAlert aria-hidden className="size-4 flex-none" />
          {l.errors[error]}
        </p>
      ) : null}

      {closed ? (
        <Link href={`/leads/${lead.id}`} className="btn-ghost mt-auto">{d.openChat}</Link>
      ) : null}

      {!closed ? (
        <>
          <form onSubmit={saveFollowUp} className="flex flex-col gap-3">
            <b>{d.followUp}</b>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {d.date}
              <input className="field font-normal" type="date" value={date} onChange={(e) => { setDate(e.target.value); setSaved(false); }} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {d.note}
              <input className="field font-normal" value={note} maxLength={120} onChange={(e) => { setNote(e.target.value); setSaved(false); }} />
            </label>
            <div className="flex items-center gap-3">
              <button type="submit" className="btn-ghost disabled:opacity-60" disabled={busy !== null}>{busy === "follow" ? d.saving : d.save}</button>
              <span role="status" className="inline-flex items-center gap-1 text-sm text-muted">
                {saved ? <><Check aria-hidden className="size-4" />{d.saved}</> : null}
              </span>
            </div>
          </form>

          <div className="mt-auto flex flex-col gap-2 pt-2">
            <Link href={`/leads/${lead.id}`} className="btn">{d.openChat}</Link>
            {asking ? (
              <form onSubmit={markLost} className="flex flex-col gap-2">
                <label className="flex flex-col gap-1.5 text-sm font-semibold">
                  {d.lostReason}
                  <input className="field font-normal" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} autoFocus />
                </label>
                <div className="flex gap-2">
                  <button type="submit" className="btn btn-compact disabled:opacity-60" disabled={busy !== null}>{d.lostConfirm}</button>
                  <button type="button" className="btn-ghost" onClick={() => setAsking(false)}>{d.cancel}</button>
                </div>
              </form>
            ) : (
              <button type="button" className="min-h-11 self-start font-semibold text-accent" onClick={() => setAsking(true)}>{d.markLost}</button>
            )}
          </div>
        </>
      ) : null}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <b>{title}</b>
      {children}
    </section>
  );
}
