"use client";

import { EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useLanguage } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { badFields, changedRates, checkDraft, isChanged, rateError, toDraft, type RateDraft, type RateRow } from "@/lib/rates";
import { createClient } from "@/lib/supabase/client";

type Message = { ok: true } | { error: keyof Dictionary["rates"]["errors"] } | null;
type Field = keyof RateDraft;

export function RatesPage({ rows }: { rows: RateRow[] | null }) {
  const { t } = useLanguage();
  const r = t.rates;
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, RateDraft>>(() =>
    Object.fromEntries((rows ?? []).map((row) => [row.key, toDraft(row)])),
  );
  const [message, setMessage] = useState<Message>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // Errors show after the first save try, or when a field is left.
  const [checked, setChecked] = useState<Set<string>>(new Set());

  if (!rows) return <p role="alert" className="text-muted">{r.loadFailed}</p>;

  const changed = rows.filter((row) => isChanged(row, drafts[row.key]));
  const busy = saving || refreshing;

  function edit(key: string, field: Field, value: string) {
    setDrafts((all) => ({ ...all, [key]: { ...all[key], [field]: value } }));
    setMessage(null);
  }

  async function save() {
    if (busy || !rows) return;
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
      const { error } = await createClient().rpc("save_service_rates", { p_rates: send });
      setMessage(error ? { error: rateError(error) } : { ok: true });
      if (!error) startRefresh(() => router.refresh());
    } catch {
      setMessage({ error: "unknown" });
    }
    setSaving(false);
  }

  function input(row: RateRow, field: Field, label: string, invalid: boolean) {
    const id = `${row.key}-${field}`;
    return (
      <label htmlFor={id} className="flex flex-col gap-1">
        <span className="text-sm text-muted md:sr-only">{label}</span>
        <span className="relative">
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">$</span>
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            className="field w-full !bg-card pl-7 tabular-nums"
            value={drafts[row.key][field]}
            aria-invalid={invalid}
            aria-describedby={invalid ? `${row.key}-error` : undefined}
            onChange={(event) => edit(row.key, field, event.target.value)}
            onBlur={() => setChecked((all) => new Set(all).add(row.key))}
          />
        </span>
      </label>
    );
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 pb-24">
      <p className="max-w-prose text-muted">{r.intro}</p>

      <div role="status" className="empty:hidden">
        {message ? (
          <p className="enter rounded-[10px] bg-soft p-3.5">{"ok" in message ? r.saved : r.errors[message.error]}</p>
        ) : null}
      </div>

      <div className="rounded-[14px] border border-line bg-card">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] gap-3 border-b border-line px-4 py-3 text-sm text-muted md:grid">
          <span>{r.service}</span>
          <span>{r.from}</span>
          <span>{r.to}</span>
          <span className="flex items-center gap-1.5" title={r.hidden}>
            {r.min}
            <EyeOff aria-hidden className="size-4" />
            <span className="sr-only">({r.hidden})</span>
          </span>
        </div>
        <ul>
          {rows.map((row) => {
            const draft = drafts[row.key];
            const problem = checked.has(row.key) ? checkDraft(draft) : null;
            const bad = problem ? badFields(draft) : [];
            const name = t.brief.services[row.key as keyof Dictionary["brief"]["services"]]?.name ?? row.key;
            return (
              <li
                key={row.key}
                className={`grid grid-cols-2 gap-3 border-t border-line px-4 py-3 first:border-t-0 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] md:items-center ${isChanged(row, draft) ? "bg-soft/40" : ""}`}
              >
                <div className="col-span-2 md:col-span-1">
                  <p className="font-bold">{name}</p>
                  <p className="text-sm text-muted">{row.unit === "second" ? r.perSecond : r.each}</p>
                </div>
                {input(row, "low", r.from, bad.includes("low"))}
                {input(row, "high", r.to, bad.includes("high"))}
                <div className="col-span-2 md:col-span-1">{input(row, "min", `${r.min} (${r.hidden})`, bad.includes("min"))}</div>
                {problem ? (
                  <p id={`${row.key}-error`} className="col-span-2 text-sm font-bold text-accent md:col-span-4">{r.fieldErrors[problem]}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Sticks to the bottom while there are unsaved changes. */}
      {changed.length > 0 ? (
        <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3 rounded-[14px] border border-line bg-card p-3 shadow-lg">
          <span className="mr-auto text-sm text-muted">{r.changed.replace("{n}", String(changed.length))}</span>
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={() => {
              setDrafts(Object.fromEntries(rows.map((row) => [row.key, toDraft(row)])));
              setChecked(new Set());
              setMessage(null);
            }}
          >
            {r.undo}
          </button>
          <button type="button" className="btn btn-compact" disabled={busy} aria-busy={busy} onClick={save}>
            {r.save}
          </button>
        </div>
      ) : null}
    </div>
  );
}
