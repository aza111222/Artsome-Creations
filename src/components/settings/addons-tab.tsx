"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLanguage } from "@/lib/i18n";
import { closeDialog, onDialogCancel, openDialog, shake, toast } from "@/lib/motion";
import { addonError, addonForm, addonPayload, checkAddon, emptyAddon, usdFrom, type Addon, type AddonForm } from "@/lib/addons";
import { parseMoney } from "@/lib/rates";
import type { Costs } from "@/lib/service-form";
import type { Task } from "@/lib/tasks";
import { createClient } from "@/lib/supabase/client";
import { RowMenu } from "./rates-tab";

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-US")}`;

/** Add-ons the studio sells on top of a service: the steps each covers and ONE price. Salespeople only pick the add-on. */
export function AddonsTab({ addons, tasks, costs }: { addons: Addon[]; tasks: Task[]; costs: Costs }) {
  const { t, language } = useLanguage();
  const a = t.tasks.addons;
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [sheet, setSheet] = useState<AddonForm | null>(null);
  const taskName = (id: string) => {
    const task = tasks.find((x) => x.id === id);
    return task ? (language === "ur-Latn" && task.nameUr) || task.name : null;
  };
  const reload = (message: string) => {
    toast(message);
    startRefresh(() => router.refresh());
  };
  const remove = async (id: string) => {
    const { error } = await createClient().rpc("delete_studio_addon", { p_id: id });
    if (error) toast(a.errors[addonError(error)]);
    else reload(a.removed);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted">{a.intro}</p>
        <button type="button" className="btn btn-compact flex-none" onClick={() => setSheet(emptyAddon())}>
          <Plus aria-hidden className="size-4" />
          {a.add}
        </button>
      </div>

      {addons.length === 0 ? (
        <p className="rounded-[14px] border border-line bg-card p-4 text-muted">{a.empty}</p>
      ) : (
        <ul className="rounded-[14px] border border-line bg-card">
          {addons.map((addon) => {
            const names = addon.steps.map(taskName).filter((x): x is string => Boolean(x));
            return (
              <li key={addon.id} className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-x-3 gap-y-1 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_9rem_2.75rem] md:items-center">
                <button type="button" className="min-w-0 text-left font-bold hover:text-accent hover:underline" onClick={() => setSheet(addonForm(addon))}>
                  {(language === "ur-Latn" && addon.nameUr) || addon.name}
                </button>
                <div className="col-start-2 row-span-2 row-start-1 md:col-start-4 md:row-span-1">
                  <RowMenu
                    label={`${a.editTitle}: ${addon.name}`}
                    items={[
                      { text: a.editTitle, onClick: () => setSheet(addonForm(addon)) },
                      { text: a.remove, onClick: () => void remove(addon.id), danger: true },
                    ]}
                  />
                </div>
                <p className="text-sm text-muted md:col-start-2 md:row-start-1">{names.length ? names.join(" · ") : a.noSteps}</p>
                <p className="text-sm font-semibold tabular-nums md:col-start-3 md:row-start-1 md:text-right">
                  {addon.pkr ? rs(addon.pkr.price) : "—"}
                  {addon.usd ? <span className="ml-2 text-xs font-normal text-muted">${addon.usd.price}</span> : null}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {sheet ? (
        <AddonSheet
          key={sheet.id ?? "new"}
          start={sheet}
          tasks={tasks}
          costs={costs}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            reload(a.saved);
          }}
          onDelete={sheet.id ? () => void remove(sheet.id!).then(() => setSheet(null)) : undefined}
        />
      ) : null}
    </div>
  );
}

function AddonSheet({ start, tasks, costs, onClose, onSaved, onDelete }: { start: AddonForm; tasks: Task[]; costs: Costs; onClose: () => void; onSaved: () => void; onDelete?: () => void }) {
  const { t, language } = useLanguage();
  const a = t.tasks.addons;
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(start);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<keyof typeof a.errors | null>(null);
  useEffect(() => {
    openDialog(ref.current);
  }, []);
  const set = (patch: Partial<AddonForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFailed(null);
  };
  const errors = checkAddon(form);
  const shown = tried ? errors : {};
  const dollars = usdFrom(parseMoney(form.pkr), costs);
  const dollarsMin = usdFrom(parseMoney(form.min), costs);

  async function save() {
    setTried(true);
    if (Object.keys(errors).length > 0) {
      requestAnimationFrame(() => {
        const first = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        shake(first ?? null);
        first?.focus({ preventScroll: true });
      });
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await createClient().rpc("save_studio_addon", { p: addonPayload(form, costs) });
      if (error) setFailed(addonError(error));
      else onSaved();
    } catch {
      setFailed("unknown");
    }
    setBusy(false);
  }

  return (
    <dialog tabIndex={-1} ref={ref} className="sheet" aria-labelledby="addon-sheet-title" onCancel={onDialogCancel} onClose={onClose} onClick={(event) => event.target === ref.current && closeDialog(ref.current)}>
      <form
        className="flex min-h-full flex-col gap-5 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="addon-sheet-title" className="text-xl">{form.id ? a.editTitle : a.addTitle}</h2>
          <button type="button" className="btn-icon min-h-11 text-muted" aria-label={a.close} onClick={() => closeDialog(ref.current)}>
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{a.name}</span>
          <input className="field !bg-card" value={form.name} maxLength={60} placeholder={a.namePh} aria-invalid={Boolean(shown.name)} onChange={(e) => set({ name: e.target.value })} />
          {shown.name ? <span className="text-sm font-bold text-accent">{a.errors.name}</span> : null}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{a.nameUr}</span>
          <input className="field !bg-card" value={form.nameUr} maxLength={60} placeholder={form.name} onChange={(e) => set({ nameUr: e.target.value })} />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">{a.covers}</legend>
          <span className="text-xs text-muted">{a.coversHint}</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {tasks.map((task) => {
              const on = form.steps.includes(task.id);
              return (
                <button
                  key={task.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ steps: on ? form.steps.filter((x) => x !== task.id) : [...form.steps, task.id] })}
                  className={`inline-flex min-h-9 items-center rounded-full px-3 text-sm ${on ? "bg-chip font-semibold text-chip-text" : "bg-inset text-muted"}`}
                >
                  {(language === "ur-Latn" && task.nameUr) || task.name}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-semibold">{a.priceTitle}</legend>
          <span className="text-xs text-muted">{a.priceHint}</span>
          <div className="mt-1 grid grid-cols-2 gap-3">
            {(["pkr", "min"] as const).map((field) => (
              <label key={field} className="flex min-w-0 flex-col gap-1.5">
                <span className="text-xs text-muted">{field === "pkr" ? a.price : a.min}</span>
                <span className="relative block">
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">Rs</span>
                  <input className="field w-full !bg-card !pl-9 tabular-nums" inputMode="decimal" autoComplete="off" value={form[field]} aria-invalid={Boolean(shown.price)} onChange={(e) => set({ [field]: e.target.value })} />
                </span>
              </label>
            ))}
          </div>
          {dollars != null ? <span className="text-xs text-muted tabular-nums">{a.usdLine.replace("{price}", `$${dollars}`).replace("{min}", `$${Math.min(dollarsMin ?? dollars, dollars)}`)}</span> : null}
          {shown.price ? <span className="text-sm font-bold text-accent">{a.errors.price}</span> : null}
        </fieldset>

        <div role="status" className="empty:hidden">
          {failed ? <p className="rounded-[10px] bg-soft p-3 text-sm font-semibold">{a.errors[failed]}</p> : null}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
          {onDelete ? (
            <button type="button" className="mr-auto min-h-11 text-sm font-semibold text-danger underline underline-offset-2" onClick={onDelete}>
              {a.remove}
            </button>
          ) : (
            <span className="mr-auto" />
          )}
          <button type="button" className="btn-ghost btn-compact" onClick={() => closeDialog(ref.current)}>
            {a.cancel}
          </button>
          <button type="submit" className="btn btn-compact" disabled={busy} aria-busy={busy}>
            {a.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
