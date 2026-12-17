"use client";

import { ListToolbar } from "@/components/shell/list-toolbar";
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, ExternalLink, List, SquareStack, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { cash, minutesText, type Currency } from "@/lib/order";
import { createClient } from "@/lib/supabase/client";
import { Collapse, SlideGroup, toast } from "@/lib/motion";

export type PaymentRow = {
  id: string;
  order_id: string;
  code: string;
  amount: number;
  currency: Currency;
  advance_pct: number;
  tid: string | null;
  proof_path: string | null;
  submitted_at: string;
  checked_at: string | null;
  note: string | null;
  /** The Accountant saw that this PKR money came from outside Pakistan. */
  from_abroad?: boolean;
  /** Network the client sent it from (country code), and whether it looked like a VPN. */
  net_country?: string | null;
  net_hidden?: boolean;
  method: string | null;
  method_kind: string | null;
  method_number: string | null;
  client: string;
  project: string;
};
type Tab = "submitted" | "received" | "rejected";
type Mode = "list" | "check";
type SortKey = "client" | "method" | "amount";
type Sort = { key: SortKey; dir: 1 | -1 } | null;
type Range = "all" | "today" | "week" | "month";
const RANGE_DAYS: Record<Exclude<Range, "all">, number> = { today: 1, week: 7, month: 30 };
// A hand check waiting longer than this shows in red.
const LATE_MINUTES = 4 * 60;

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const waited = (iso: string, now: number) => (now - new Date(iso).getTime()) / 60000;

/** Accountant (or Owner): payments to check by hand. List mode is the default; check mode shows one at a time. */
export function PaymentsPage({ initial }: { initial: PaymentRow[] | null }) {
  const { t } = useLanguage();
  const p = t.payments;
  const [tab, setTab] = useState<Tab>("submitted");
  const [mode, setMode] = useState<Mode>("list");
  const [lists, setLists] = useState<Partial<Record<Tab, PaymentRow[] | null>>>({ submitted: initial });
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<string | null>(null);
  const [onlyLate, setOnlyLate] = useState(false);
  const [range, setRange] = useState<Range>("all");
  const [sort, setSort] = useState<Sort>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async (which: Tab) => {
    const { data, error } = await createClient().rpc("payments_list", { p_status: which });
    setLists((l) => ({ ...l, [which]: error ? null : ((data as PaymentRow[]) ?? []) }));
    setNow(Date.now());
  }, []);
  useEffect(() => {
    // Each tab loads the first time it opens.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!(tab in lists)) void load(tab);
  }, [tab, lists, load]);

  const list = lists[tab];
  // Methods that exist in this tab, with how many rows each has (counts follow the search box).
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!list || !q) return list ?? [];
    return list.filter((x) => [x.client, x.code, x.tid ?? "", x.project].some((v) => v.toLowerCase().includes(q)));
  }, [list, query]);
  // Late and date filters apply first; the method chips then count what is left.
  const inScope = useMemo(() => {
    const cutoff = range === "all" ? 0 : now - RANGE_DAYS[range] * 86400000;
    return searched.filter(
      (x) =>
        (tab !== "submitted" || !onlyLate || waited(x.submitted_at, now) > LATE_MINUTES) &&
        (tab === "submitted" || new Date(x.checked_at ?? x.submitted_at).getTime() >= cutoff),
    );
  }, [searched, onlyLate, range, tab, now]);
  const methods = useMemo(() => {
    const counts = new Map<string, number>();
    for (const x of inScope) counts.set(x.method ?? "—", (counts.get(x.method ?? "—") ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [inScope]);
  const activeMethod = method && methods.some(([m]) => m === method) ? method : null;
  const shown = useMemo(() => {
    const rows = inScope.filter((x) => !activeMethod || (x.method ?? "—") === activeMethod);
    if (!sort) return rows;
    const text = (x: PaymentRow) => (sort.key === "client" ? x.client : (x.method ?? ""));
    return [...rows].sort((a, b) =>
      sort.key === "amount" ? sort.dir * (a.currency.localeCompare(b.currency) || a.amount - b.amount) : sort.dir * text(a).localeCompare(text(b)),
    );
  }, [inScope, activeMethod, sort]);
  const filtering = Boolean(query.trim() || activeMethod || onlyLate || (tab !== "submitted" && range !== "all"));
  const chip =
    "min-h-9 rounded-full border border-line px-3.5 text-sm font-semibold whitespace-nowrap text-muted aria-pressed:border-text aria-pressed:bg-text aria-pressed:text-card";

  async function decide(ids: string[], received: boolean, note?: string) {
    if (busy || ids.length === 0) return false;
    setBusy(true);
    const supabase = createClient();
    let ok = 0;
    for (const id of ids) {
      const { error } = await supabase.rpc("decide_advance", { p_payment: id, p_received: received, p_note: received ? null : (note ?? null) });
      if (!error) ok += 1;
    }
    setBusy(false);
    setSelected(new Set());
    if (ok === ids.length) {
      setDone(null);
      toast((received ? p.doneMany : p.doneNotMany).replace("{n}", String(ok)));
    } else setDone(p.partly.replace("{ok}", String(ok)).replace("{n}", String(ids.length)));
    await Promise.all([load("submitted"), load(received ? "received" : "rejected")]);
    return ok === ids.length;
  }

  const tabs: Tab[] = ["submitted", "received", "rejected"];
  const toCheck = lists.submitted?.length ?? 0;
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      {/* Same layout as Services and Leads: title and view switch first, then the shared toolbar (search on the left), tabs under it. */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Always shown, so switching tabs never removes it or moves the page. Only "To check" has two views. */}
        <SlideGroup kind="pill" active={tab === "submitted" ? mode : "list"} role="group" aria-label={p.viewLabel} className="inline-flex rounded-[10px] bg-line/50 p-[3px]">
            {(["list", "check"] as const).map((m) => {
              const Icon = m === "list" ? List : SquareStack;
              const on = (tab === "submitted" ? mode : "list") === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={on}
                  disabled={tab !== "submitted"}
                  onClick={() => setMode(m)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap disabled:cursor-default ${on ? "bg-card font-semibold shadow-sm" : "text-muted"} ${tab !== "submitted" ? "opacity-50" : ""}`}
                >
                  <Icon aria-hidden className="size-4" />
                  {p.modes[m]}
                </button>
              );
            })}
        </SlideGroup>
      </div>
      <ListToolbar search={{ value: query, onChange: setQuery, placeholder: p.search }} />
      <SlideGroup kind="line" active={tab} role="tablist" aria-label={p.title} className="flex gap-7 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-line">
        {tabs.map((x) => (
          <button
            key={x}
            type="button"
            role="tab"
            aria-selected={tab === x}
            onClick={() => {
              setTab(x);
              setSelected(new Set());
            }}
            className="-mb-px min-h-11 border-b-2 border-transparent font-bold whitespace-nowrap text-muted aria-selected:border-btn aria-selected:text-btn"
          >
            {p.tabs[x]}
            {x === "submitted" && toCheck ? <span className="ml-1.5 font-normal">{toCheck}</span> : null}
          </button>
        ))}
      </SlideGroup>

      {list && list.length > 0 ? (
        <div className="-mt-1 flex items-center gap-2 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5" role="group" aria-label={p.filters}>
          <button type="button" className={chip} aria-pressed={!activeMethod} onClick={() => setMethod(null)}>
            {p.allMethods} {inScope.length}
          </button>
          {methods.map(([m, n]) => (
            <button key={m} type="button" className={chip} aria-pressed={activeMethod === m} onClick={() => setMethod(activeMethod === m ? null : m)}>
              {m} {n}
            </button>
          ))}
          {tab === "submitted" ? (
            <button type="button" className={`${chip} ml-auto`} aria-pressed={onlyLate} onClick={() => setOnlyLate(!onlyLate)}>
              {p.onlyLate}
            </button>
          ) : (
            <label className="ml-auto flex items-center gap-2 text-sm text-muted">
              {p.rangeLabel}
              <select className="field !min-h-9 !w-auto !py-0 text-text" value={range} onChange={(e) => setRange(e.target.value as Range)}>
                {(["all", "today", "week", "month"] as const).map((r) => (
                  <option key={r} value={r}>
                    {p.range[r]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      ) : null}

      <p className="text-sm text-muted">{p.intro}</p>

      <Collapse show={done !== null} gap={16}>
        <p role="alert" className="rounded-[10px] bg-soft p-3.5">{done}</p>
      </Collapse>

      {list === null ? (
        <p role="alert" className="text-muted">{p.loadFailed}</p>
      ) : list === undefined ? (
        <p role="status" className="py-10 text-center text-muted">{p.loading}</p>
      ) : shown.length === 0 ? (
        <div className="rounded-[14px] border border-line bg-card px-6 py-12 text-center">
          <p className="font-display text-xl font-semibold">{filtering ? p.noMatchTitle : tab === "submitted" ? p.allDone : p.historyEmpty}</p>
          <p className="mt-1 text-muted">{filtering ? p.noMatch : tab === "submitted" ? p.empty : p.historyHint}</p>
        </div>
      ) : tab === "submitted" && mode === "check" ? (
        <CheckMode rows={shown} busy={busy} onDecide={(id, received, note) => decide([id], received, note)} />
      ) : (
        <ListMode rows={shown} sort={sort} onSort={setSort} now={now} actionable={tab === "submitted"} selected={selected} setSelected={setSelected} busy={busy} onDecide={decide} />
      )}
    </div>
  );
}

function useProofUrl(path: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    void createClient()
      .storage.from("payment-proofs")
      .createSignedUrl(path, 600)
      .then(({ data }) => live && setUrl(data?.signedUrl ?? null));
    return () => {
      live = false;
    };
  }, [path]);
  return url;
}

function ProofLink({ path }: { path: string | null }) {
  const { t } = useLanguage();
  const url = useProofUrl(path);
  if (!path) return <span className="text-muted">—</span>;
  return (
    <a href={url ?? undefined} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent underline-offset-2 hover:underline">
      {t.payments.view}
      <ExternalLink aria-hidden className="size-3.5" />
    </a>
  );
}

const countryName = (code: string) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
};

/** PKR payment that came from outside Pakistan (Wise, remittance): two taps, then the client moves to USD. */
function AbroadMark({ row }: { row: PaymentRow }) {
  const { t } = useLanguage();
  const r = t.region;
  // A PKR payment sent from a foreign network (or a VPN) opens the question by itself.
  const foreign = row.currency === "PKR" && (Boolean(row.net_country && row.net_country !== "PK") || Boolean(row.net_hidden));
  const [asking, setAsking] = useState(foreign);
  const [busy, setBusy] = useState(false);
  const [marked, setMarked] = useState(Boolean(row.from_abroad));
  if (row.currency !== "PKR") return null;
  if (marked) return <span className="mt-0.5 inline-flex rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn-text">{r.abroadTag}</span>;
  return asking ? (
    <span className="mt-1 flex max-w-60 flex-col gap-1 text-xs">
      {foreign ? (
        <span className="inline-flex w-fit rounded-md bg-warn-soft px-2 py-0.5 font-semibold text-warn-text">
          {r.foreignNet.replace("{country}", row.net_hidden ? "VPN" : countryName(row.net_country!))}
        </span>
      ) : null}
      <span className="text-muted">{r.fromAbroadHint}</span>
      <span className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          className="font-semibold text-accent underline underline-offset-2"
          onClick={async () => {
            setBusy(true);
            const { error } = await createClient().rpc("mark_paid_abroad", { p_payment: row.id });
            setBusy(false);
            if (!error) setMarked(true);
          }}
        >
          {r.fromAbroad}
        </button>
        <button type="button" className="text-muted" onClick={() => setAsking(false)}>
          {t.quote.approve.cancel}
        </button>
      </span>
    </span>
  ) : (
    <button type="button" className="mt-0.5 text-xs text-muted underline underline-offset-2 hover:text-accent" onClick={() => setAsking(true)}>
      {r.fromAbroad}?
    </button>
  );
}

/** Rows: who on the left; method, TID and amount right next to the buttons (what you compare with the bank). */
function ListMode({
  rows,
  sort,
  onSort,
  now,
  actionable,
  selected,
  setSelected,
  busy,
  onDecide,
}: {
  rows: PaymentRow[];
  sort: Sort;
  onSort: (s: Sort) => void;
  now: number;
  actionable: boolean;
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
  busy: boolean;
  onDecide: (ids: string[], received: boolean, note?: string) => Promise<boolean>;
}) {
  const { t } = useLanguage();
  const p = t.payments;
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  // Click a header: A to Z, click again: Z to A, once more: back to the normal order.
  const sortHead = (key: SortKey, label: string) => {
    const on = sort?.key === key;
    return (
      <button
        type="button"
        onClick={() => onSort(!on ? { key, dir: 1 } : sort.dir === 1 ? { key, dir: -1 } : null)}
        className="inline-flex min-h-8 items-center gap-1 font-semibold hover:text-text"
        aria-label={p.sortBy.replace("{col}", label)}
      >
        {label}
        {on ? sort.dir === 1 ? <ArrowUp aria-hidden className="size-3.5 text-accent" /> : <ArrowDown aria-hidden className="size-3.5 text-accent" /> : null}
      </button>
    );
  };
  const ariaSort = (key: SortKey) => (sort?.key === key ? (sort.dir === 1 ? ("ascending" as const) : ("descending" as const)) : undefined);
  const late = (x: PaymentRow) => actionable && waited(x.submitted_at, now) > LATE_MINUTES;
  const waitText = (x: PaymentRow) => (actionable ? minutesText(waited(x.submitted_at, now)) : when(x.checked_at ?? x.submitted_at));

  // Row actions are a matched quiet pair (same border and height). The one orange button on the page is
  // "Mark received" for a selection (ui-ux-pro-max: primary-action, consistency).
  const buttons = (x: PaymentRow, wide = false) =>
    actionable ? (
      <span className={`flex flex-none items-center gap-1.5 ${wide ? "w-full" : ""}`}>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onDecide([x.id], true)}
          aria-label={p.receivedFor.replace("{client}", x.client)}
          className={`btn-ghost !min-h-9 !px-3 text-sm text-accent ${wide ? "flex-1" : ""}`}
        >
          <Check aria-hidden className="size-4" />
          {p.received}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setNoteFor(x.id);
            setNote("");
          }}
          aria-label={p.notReceivedFor.replace("{client}", x.client)}
          title={p.notReceived}
          className="btn-ghost !size-9 !min-h-9 !p-0 text-muted hover:text-accent"
        >
          <X aria-hidden className="size-4" />
        </button>
      </span>
    ) : null;

  const noteBox = (x: PaymentRow) =>
    noteFor === x.id ? (
      <div className="mt-2 flex flex-col gap-2 rounded-xl bg-inset p-3">
        <label className="flex flex-col gap-1.5 text-sm text-muted">
          {p.noteLabel}
          <textarea className="field text-text" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
        </label>
        <div className="flex gap-2">
          <button type="button" className="btn btn-compact" disabled={busy || !note.trim()} onClick={() => void onDecide([x.id], false, note.trim()).then(() => setNoteFor(null))}>
            {p.sendNote}
          </button>
          <button type="button" className="btn-ghost" onClick={() => setNoteFor(null)}>
            {t.quote.approve.cancel}
          </button>
        </div>
      </div>
    ) : null;

  return (
    <div className="flex flex-col gap-3">
      {actionable && selected.size > 0 ? (
        <div className="enter flex items-center gap-3 rounded-xl bg-soft px-4 py-2.5 text-sm">
          <b>{p.selected.replace("{n}", String(selected.size))}</b>
          <button type="button" className="btn btn-compact ml-auto" disabled={busy} onClick={() => void onDecide([...selected], true)}>
            <Check aria-hidden className="size-4" />
            {p.markReceived}
          </button>
        </div>
      ) : null}

      {/* Wide screens: a table. The shaded columns are what you compare with the bank. */}
      <div className="hidden overflow-x-auto rounded-[14px] border border-line bg-card md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted [&_th]:border-b [&_th]:border-line [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-semibold">
              {actionable ? (
                <th className="w-10">
                  <span className="sr-only">{p.select}</span>
                </th>
              ) : null}
              <th aria-sort={ariaSort("client")}>{sortHead("client", p.client)}</th>
              <th>{p.proof}</th>
              <th className="bg-inset" aria-sort={ariaSort("method")}>{sortHead("method", p.method)}</th>
              <th className="bg-inset">TID</th>
              <th className="bg-inset" aria-sort={ariaSort("amount")}>{sortHead("amount", p.amount)}</th>
              <th className="bg-inset">{actionable ? <span className="sr-only">{p.actions}</span> : p.result}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} className={`align-middle [&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5 ${selected.has(x.id) ? "bg-soft/60" : ""}`}>
                {actionable ? (
                  <td>
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--btn)]"
                      checked={selected.has(x.id)}
                      onChange={() => toggle(x.id)}
                      aria-label={p.selectRow.replace("{client}", x.client)}
                    />
                  </td>
                ) : null}
                <td>
                  <b className="block">{x.client}</b>
                  <span className={`text-xs ${late(x) ? "font-bold text-accent" : "text-muted"}`}>
                    {x.code} · {waitText(x)}
                    {late(x) ? ` · ${p.late}` : ""}
                  </span>
                  {noteBox(x)}
                  {!actionable && x.note ? <span className="block text-xs text-muted">{x.note}</span> : null}
                </td>
                <td>
                  <ProofLink path={x.proof_path} />
                </td>
                <td className="bg-inset/60">
                  <span className="block">{x.method ?? "—"}</span>
                  <AbroadMark row={x} />
                </td>
                <td className="bg-inset/60 font-semibold tabular-nums">{x.tid ?? "—"}</td>
                <td className="bg-inset/60 font-semibold whitespace-nowrap tabular-nums">{cash(x.amount, x.currency)}</td>
                <td className="bg-inset/60">{actionable ? buttons(x) : <span className={x.note ? "text-accent" : "text-ok"}>{p.tabs[x.note ? "rejected" : "received"]}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: cards, with big buttons under the thumb. */}
      <ul className="flex flex-col gap-2.5 md:hidden">
        {rows.map((x) => (
          <li key={x.id} className="flex flex-col gap-2 rounded-[14px] border border-line bg-card p-3.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">
                <b>{x.client}</b> · {x.code}
              </span>
              <span className={`flex-none text-xs ${late(x) ? "font-bold text-accent" : "text-muted"}`}>{waitText(x)}</span>
            </div>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs text-muted">{x.method ?? "—"} · TID</span>
                <b className="block truncate text-base tabular-nums">{x.tid ?? "—"}</b>
                <AbroadMark row={x} />
              </div>
              <b className="text-lg whitespace-nowrap tabular-nums">{cash(x.amount, x.currency)}</b>
            </div>
            <span className="text-xs">
              <ProofLink path={x.proof_path} />
            </span>
            {buttons(x, true)}
            {noteBox(x)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One payment at a time, sized to fit the screen; the next one opens after a choice. Keys: R, N, arrows. */
function CheckMode({ rows, busy, onDecide }: { rows: PaymentRow[]; busy: boolean; onDecide: (id: string, received: boolean, note?: string) => Promise<boolean> }) {
  const { t } = useLanguage();
  const p = t.payments;
  const [index, setIndex] = useState(0);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  const x = rows[Math.min(index, rows.length - 1)];
  const url = useProofUrl(x?.proof_path ?? null);
  const pdf = x?.proof_path?.toLowerCase().endsWith(".pdf");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (!x || asking || busy || target.closest("input, textarea, select")) return;
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        void onDecide(x.id, true).then((ok) => setError(!ok));
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setAsking(true);
      } else if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, rows.length - 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking, busy, x, rows.length, onDecide]);

  if (!x) return null;
  return (
    <section aria-label={x.client} className="flex h-[calc(100dvh-13rem)] min-h-[420px] flex-col gap-4 rounded-[14px] border border-line bg-card p-4 md:flex-row">
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-inset p-2">
        {x.proof_path && url && !pdf ? (
          // Private, short-lived link; a plain img is fine.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={p.proofAlt.replace("{client}", x.client)} className="max-h-full max-w-full object-contain" />
        ) : x.proof_path ? (
          <a href={url ?? undefined} target="_blank" rel="noreferrer" className="btn-ghost">
            <ExternalLink aria-hidden className="size-4" />
            {pdf ? p.openPdf : p.loadingProof}
          </a>
        ) : (
          <p className="text-center text-sm text-muted">{p.noProof}</p>
        )}
      </div>
      <div className="flex w-full flex-none flex-col gap-3 md:w-[340px]">
        <div className="flex items-center justify-between">
          <b className="font-display text-lg">{x.client}</b>
          <span className="flex items-center gap-1 text-sm text-muted">
            <button type="button" className="btn-icon !size-8 !min-h-8" disabled={index === 0} onClick={() => setIndex(index - 1)} aria-label={p.previous}>
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            {p.position.replace("{i}", String(Math.min(index, rows.length - 1) + 1)).replace("{n}", String(rows.length))}
            <button type="button" className="btn-icon !size-8 !min-h-8" disabled={index >= rows.length - 1} onClick={() => setIndex(index + 1)} aria-label={p.next}>
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </span>
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl bg-inset px-4 py-3 text-sm">
          <span className="flex justify-between gap-3">
            <span className="text-muted">{p.method}</span>
            <span className="text-right">
              {x.method ?? "—"} {x.method_number ? `· ${x.method_number}` : ""}
            </span>
          </span>
          <span className="flex justify-between gap-3">
            <span className="text-muted">TID</span>
            <b className="text-base tabular-nums">{x.tid ?? "—"}</b>
          </span>
          <span className="flex justify-between gap-3">
            <span className="text-muted">{p.amount}</span>
            <b className="text-base tabular-nums">{cash(x.amount, x.currency)}</b>
          </span>
          <span className="flex justify-between gap-3">
            <span className="text-muted">{p.reference}</span>
            <span>{x.code}</span>
          </span>
          <span className="flex justify-between gap-3">
            <span className="text-muted">{p.sent}</span>
            <span>{when(x.submitted_at)}</span>
          </span>
        </div>
        {error ? (
          <p role="alert" className="flex items-center gap-1.5 text-sm font-semibold text-accent">
            <TriangleAlert aria-hidden className="size-4" />
            {p.notWaiting}
          </p>
        ) : null}
        {asking ? (
          <div className="flex flex-col gap-2 rounded-xl bg-inset p-3">
            <label className="flex flex-col gap-1.5 text-sm text-muted">
              {p.noteLabel}
              <textarea className="field text-text" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-compact flex-1"
                disabled={busy || !note.trim()}
                onClick={() =>
                  void onDecide(x.id, false, note.trim()).then(() => {
                    setAsking(false);
                    setNote("");
                  })
                }
              >
                {p.sendNote}
              </button>
              <button type="button" className="btn-ghost" onClick={() => setAsking(false)}>
                {t.quote.approve.cancel}
              </button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => void onDecide(x.id, true).then((ok) => setError(!ok))}>
              {p.received} <kbd className="ml-1 rounded border border-white/50 px-1.5 text-xs">R</kbd>
            </button>
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setAsking(true)}>
              {p.notReceived} <kbd className="ml-1 rounded border border-line px-1.5 text-xs">N</kbd>
            </button>
          </>
        )}
        <p className="mt-auto text-xs text-muted">{p.checkHint}</p>
      </div>
    </section>
  );
}
