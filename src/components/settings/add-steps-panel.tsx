"use client";

import { Check, Plus, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { closeDialog, onDialogCancel, openDialog } from "@/lib/motion";
import { useLanguage } from "@/lib/i18n";
import { basisFor, emptyTask, hoursText, TASK_PARTS, type Task, type TaskPart } from "@/lib/tasks";
import type { Unit } from "@/lib/service-form";
import { TaskSheet } from "./tasks-tab";

/**
 * Pick several steps from the Tasks library, in a right side panel.
 * Tasks already in the service, or counted the other way (every piece in a per-second service), show but can't be picked.
 */
export function AddStepsPanel({
  tasks,
  unit,
  serviceName,
  addedIds,
  onClose,
  onAdd,
  canCreate = true,
  anyBasis = false,
  subtitle,
}: {
  tasks: Task[];
  unit: Unit;
  serviceName: string;
  addedIds: Set<string>;
  onClose: () => void;
  onAdd: (picked: Task[]) => void;
  /** The Salesperson's quote picks from the library but never makes tasks. */
  canCreate?: boolean;
  /** A quote line can mix per-second and per-item tasks, so nothing is held back for its kind. */
  anyBasis?: boolean;
  subtitle?: string;
}) {
  const { t } = useLanguage();
  const p = t.rates.panel;
  const g = p.page;
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [part, setPart] = useState<TaskPart | "all">("all");
  const [picked, setPicked] = useState<string[]>([]);
  // Tasks made here, before the page's task list reloads.
  const [made, setMade] = useState<Task[]>([]);
  const [creating, setCreating] = useState(false);
  useEffect(() => openDialog(ref.current), []);

  const all = [...tasks, ...made.filter((m) => !tasks.some((x) => x.id === m.id))];
  const own = basisFor(unit);
  const blocked = (task: Task): string | null =>
    addedIds.has(task.id) ? g.added : !anyBasis && task.basis !== "order" && task.basis !== own ? (task.basis === "item" ? g.onlyItem : g.onlySecond) : null;
  const needle = query.trim().toLowerCase();
  const shown = all
    .filter((x) => (part === "all" || x.part === part) && (!needle || x.name.toLowerCase().includes(needle)))
    // Pickable first, then the ones already added, then the other kind.
    .sort((a, b) => rank(a) - rank(b));
  function rank(task: Task) {
    return addedIds.has(task.id) ? 1 : blocked(task) ? 2 : 0;
  }
  const count = (key: TaskPart | "all") => all.filter((x) => key === "all" || x.part === key).length;
  const toggle = (id: string) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  return (
    <dialog
      tabIndex={-1}
      ref={ref}
      className="sheet sheet-wide !overflow-hidden"
      aria-labelledby="add-steps-title"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && closeDialog(ref.current)}
    >
      <div className="flex h-full flex-col">
        <div aria-hidden className="flex flex-none justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-line" />
        </div>
        <div className="flex flex-col gap-3 border-b border-line/60 p-5">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <h2 id="add-steps-title" className="text-xl">{g.stepsPanel}</h2>
              <span className="text-sm text-muted">
                {subtitle ?? `${serviceName} · ${g.soldAs.replace("{unit}", p.units[unit])}`}
              </span>
            </div>
            <button type="button" className="btn-icon min-h-11 flex-none text-muted" aria-label={p.close} onClick={() => closeDialog(ref.current)}>
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <label className="relative">
            <span className="sr-only">{p.searchSteps}</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input className="field w-full !rounded-xl !bg-card !pl-9" value={query} placeholder={p.searchSteps} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(["all", ...TASK_PARTS] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={part === key}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${part === key ? "bg-text text-card" : "bg-inset text-muted hover:text-text"}`}
                onClick={() => setPart(key)}
              >
                {key === "all" ? p.pickAll : t.tasks.parts[key]}
                <span className={`tabular-nums ${part === key ? "opacity-70" : ""}`}>{count(key)}</span>
              </button>
            ))}
          </div>
        </div>

        <ul className="thin-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-2">
          {shown.length === 0 ? <li className="p-3 text-sm text-muted">{all.length > 0 ? t.tasks.noMatch : p.pickNone}</li> : null}
          {shown.map((task) => {
            const why = blocked(task);
            const on = picked.includes(task.id);
            return (
              <li key={task.id}>
                <label
                  className={`flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 ${why ? "opacity-55" : "cursor-pointer hover:bg-inset"}`}
                >
                  <input type="checkbox" className="sr-only" checked={on} disabled={Boolean(why)} onChange={() => toggle(task.id)} />
                  <span
                    aria-hidden
                    className={`inline-flex size-5 flex-none items-center justify-center rounded-md border ${on ? "border-btn bg-btn text-on" : "border-line bg-card"}`}
                  >
                    {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{task.name}</span>
                    <span className="truncate text-xs text-muted">
                      {t.tasks.parts[task.part]} · {t.tasks.bases[task.basis]}
                    </span>
                  </span>
                  {why ? (
                    <span className="flex-none rounded-full bg-inset px-2.5 py-0.5 text-xs whitespace-nowrap text-muted">{why}</span>
                  ) : (
                    <span className="flex-none text-sm font-semibold whitespace-nowrap tabular-nums">{hoursText(task, t.tasks.hoursUnit)}</span>
                  )}
                </label>
              </li>
            );
          })}
          {canCreate ? (
            <li>
              <button type="button" className="flex min-h-12 w-full items-center gap-2 rounded-xl px-2 text-sm font-semibold text-accent hover:bg-inset" onClick={() => setCreating(true)}>
                <Plus aria-hidden className="size-4" />
                {g.createTask}
              </button>
            </li>
          ) : null}
        </ul>

        <div className="flex items-center gap-2.5 border-t border-line/60 p-4">
          <span className="mr-auto text-sm text-muted tabular-nums">{g.nSelected.replace("{n}", String(picked.length))}</span>
          <button type="button" className="btn-ghost btn-compact !rounded-[14px]" onClick={() => closeDialog(ref.current)}>
            {p.cancel}
          </button>
          <button
            type="button"
            className="btn btn-compact !rounded-[14px]"
            disabled={picked.length === 0}
            onClick={() => {
              onAdd(picked.map((id) => all.find((x) => x.id === id)).filter((x): x is Task => Boolean(x)));
              closeDialog(ref.current);
            }}
          >
            {picked.length === 1 ? g.addOneStep : g.addSteps.replace("{n}", String(picked.length))}
          </button>
        </div>
      </div>

      {creating ? (
        <TaskSheet
          start={{ ...emptyTask(), basis: own, part: part === "all" ? "overall" : part }}
          locked={false}
          onClose={() => setCreating(false)}
          onSaved={(saved) => {
            setCreating(false);
            if (saved) {
              setMade((list) => [...list, saved]);
              if (!blocked(saved)) setPicked((list) => [...list, saved.id]);
            }
            startTransition(() => router.refresh());
          }}
        />
      ) : null}
    </dialog>
  );
}
