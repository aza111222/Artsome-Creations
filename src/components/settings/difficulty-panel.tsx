"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { closeDialog, onDialogCancel, openDialog, toast } from "@/lib/motion";
import { useLanguage } from "@/lib/i18n";
import { examplesPayload, type Costs, type ExamplesDraft } from "@/lib/service-form";
import { createClient } from "@/lib/supabase/client";

const LEVELS = ["simple", "medium", "hard"] as const;
type Level = (typeof LEVELS)[number];

/**
 * Difficulty examples as a right side panel: one example per level (Simple, Medium, Hard).
 * One example per level is kept under the "overall" Part; older Part examples only fill an empty box.
 * A saved service saves here at once; a new one keeps them for the page's Save.
 */
export function DifficultyPanel({
  examples,
  costs,
  serviceKey,
  serviceName,
  onClose,
  onSaved,
}: {
  examples: ExamplesDraft;
  costs: Costs;
  serviceKey: string | null;
  serviceName: string;
  onClose: () => void;
  onSaved: (next: ExamplesDraft, stored: boolean) => void;
}) {
  const { t } = useLanguage();
  const p = t.rates.panel;
  const g = p.page;
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState<Record<Level, string>>(() =>
    Object.fromEntries(LEVELS.map((l) => [l, examples.overall[l] || examples.character[l] || examples.background[l] || ""])) as Record<Level, string>,
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => openDialog(ref.current), []);

  const written = LEVELS.filter((l) => text[l].trim()).length;
  const times: Record<Level, number | null> = { simple: 1, medium: costs.difficultyMedium ?? null, hard: costs.difficultyHard ?? null };

  async function save() {
    if (busy) return;
    const next: ExamplesDraft = { ...examples, overall: { simple: text.simple.trim(), medium: text.medium.trim(), hard: text.hard.trim() } };
    if (!serviceKey) {
      onSaved(next, false);
      return closeDialog(ref.current);
    }
    setBusy(true);
    setFailed(false);
    try {
      const { error } = await createClient().rpc("save_difficulty_examples", { p_service: serviceKey, p: examplesPayload(next) });
      if (error) setFailed(true);
      else {
        onSaved(next, true);
        toast(g.diffSaved);
        closeDialog(ref.current);
      }
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <dialog
      tabIndex={-1}
      ref={ref}
      className="sheet sheet-wide !overflow-hidden"
      aria-labelledby="difficulty-title"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && closeDialog(ref.current)}
    >
      <div className="flex h-full flex-col">
        <div aria-hidden className="flex flex-none justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-line" />
        </div>
        <div className="flex items-start gap-3 border-b border-line/60 p-5">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id="difficulty-title" className="text-xl">{g.diffTitle}</h2>
            <span className="text-sm text-muted">
              {serviceName} · {g.diffWritten.replace("{n}", String(written))}
            </span>
            <p className="mt-1 text-sm text-muted">{g.diffHint}</p>
          </div>
          <button type="button" className="btn-icon min-h-11 flex-none text-muted" aria-label={p.close} onClick={() => closeDialog(ref.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="thin-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-5">
          {LEVELS.map((level) => {
            const done = text[level].trim() !== "";
            return (
              <label key={level} className="flex flex-col gap-2 rounded-[20px] border border-line p-4">
                <span className="flex items-center gap-2">
                  <b className="flex-1">
                    {p.levels[level]} {times[level] != null ? <span className="font-normal text-muted">× {times[level]}</span> : null}
                  </b>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${done ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn-text"}`}
                  >
                    {done ? g.diffDone : g.diffNeeds}
                  </span>
                </span>
                <textarea
                  className="field min-h-20 w-full resize-y !rounded-xl !bg-card"
                  rows={2}
                  maxLength={160}
                  placeholder={p.examplePh}
                  value={text[level]}
                  onChange={(e) => setText((x) => ({ ...x, [level]: e.target.value }))}
                />
              </label>
            );
          })}
          {failed ? <p className="rounded-xl bg-soft p-3 text-sm font-semibold">{p.errors.unknown}</p> : null}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-line/60 p-4">
          <button type="button" className="btn-ghost btn-compact !rounded-[14px]" onClick={() => closeDialog(ref.current)}>
            {p.cancel}
          </button>
          <button type="button" className="btn btn-compact !rounded-[14px]" disabled={busy} aria-busy={busy} onClick={() => void save()}>
            {g.diffSave}
          </button>
        </div>
      </div>
    </dialog>
  );
}
