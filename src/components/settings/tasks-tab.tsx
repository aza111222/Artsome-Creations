"use client";

import { ChevronRight, CircleHelp, Plus, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { isTaskIconKey, TASK_ICONS, taskIcon, taskIconKey, type TaskIconKey } from "@/lib/task-icons";
import { useLanguage } from "@/lib/i18n";
import {
  closeDialog,
  Collapse,
  onDialogCancel,
  openDialog,
  shake,
  SlideGroup,
  toast,
} from "@/lib/motion";
import type { RateRow } from "@/lib/rates";
import {
  checkTask,
  emptyTask,
  hoursText,
  SECONDS_TYPED,
  storedHours,
  taskError,
  taskForm,
  taskPayload,
  TASK_BASES,
  TASK_PARTS,
  type Task,
  type TaskPart,
  type TaskForm,
} from "@/lib/tasks";
import { createClient } from "@/lib/supabase/client";
import { RowMenu } from "./rates-tab";

const COLS = "md:grid-cols-[minmax(0,1.6fr)_11rem_6rem_7rem_2.75rem]";

/** The Tasks library: every piece of work once, with its hours. Services pick their steps from here. */
export function TasksTab({
  tasks,
  rows,
  onOpenService,
}: {
  tasks: Task[];
  rows: RateRow[];
  /** Jump to the Services tab with this service's panel open. */
  onOpenService?: (key: string) => void;
}) {
  const { t } = useLanguage();
  const k = t.tasks;
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [sheet, setSheet] = useState<TaskForm | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  const [part, setPart] = useState<TaskPart | "all">("all");
  const [usedOpen, setUsedOpen] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [withId, setWithId] = useState("");
  const [busy, setBusy] = useState(false);
  const confirm = useRef<HTMLDialogElement>(null);

  const serviceName = (row: RateRow) =>
    row.label ??
    (t.brief.services as Record<string, { name: string } | undefined>)[row.key]
      ?.name ??
    row.key;
  const servicesOf = (id: string) =>
    rows.filter((row) => row.workSteps?.some((w) => w.taskId === id));
  const usedIn = (id: string) => servicesOf(id).length;
  const reload = (text: string) => {
    toast(text);
    startRefresh(() => router.refresh());
  };

  const askDelete = (task: Task) => {
    setSheet(null);
    setReplacing(false);
    setWithId("");
    setDeleting(task);
    openDialog(confirm.current);
  };
  async function doDelete(task: Task, replaceWith: string | null) {
    if (busy) return;
    setBusy(true);
    const db = createClient();
    const inUse = usedIn(task.id) > 0;
    const { error } = inUse
      ? await db.rpc("delete_task_in_use", {
          p_id: task.id,
          p_with: replaceWith,
        })
      : await db.rpc("delete_task", { p_id: task.id });
    setBusy(false);
    if (error) return toast(k.errors[taskError(error)]);
    confirm.current?.close();
    reload(replaceWith ? k.replacedDone : k.removed);
  }
  const usesDeleting = deleting ? usedIn(deleting.id) : 0;
  const usedBy = deleting ? servicesOf(deleting.id) : [];
  const sameKind = deleting
    ? tasks.filter((x) => x.id !== deleting.id && x.basis === deleting.basis)
    : [];

  const q = query.trim().toLowerCase();
  const matches = q
    ? tasks.filter(
        (x) =>
          x.name.toLowerCase().includes(q) ||
          (x.nameUr ?? "").toLowerCase().includes(q) ||
          k.parts[x.part].toLowerCase().includes(q),
      )
    : tasks;
  const countOf = (p: TaskPart) => matches.filter((x) => x.part === p).length;
  const shown =
    part === "all" ? matches : matches.filter((x) => x.part === part);
  const groups = TASK_PARTS.map((p) => ({
    part: p,
    items: shown.filter((x) => x.part === p),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-label={k.help}
          aria-expanded={help}
          title={k.help}
          className="inline-flex size-9 items-center justify-center rounded-full border border-line text-muted hover:text-text"
          onClick={() => setHelp((v) => !v)}
        >
          <CircleHelp aria-hidden className="size-4" />
        </button>
        <label className="relative min-w-0 max-w-xs flex-1">
          <span className="sr-only">{k.search}</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          />
          <input
            className="field w-full !pl-9"
            value={query}
            placeholder={k.searchPh}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div role="group" aria-label={k.part} className="flex flex-wrap gap-2">
          {(["all", ...TASK_PARTS] as const).map((p) => {
            const n = p === "all" ? matches.length : countOf(p);
            const on = part === p;
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => setPart(p)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${on ? "bg-text text-card" : "bg-inset text-muted hover:text-text"}`}
              >
                {p === "all" ? k.all : k.parts[p]}
                <span className="font-normal tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <span className="flex-1" />
        <button
          type="button"
          className="btn btn-compact"
          onClick={() => setSheet(emptyTask())}
        >
          <Plus aria-hidden className="size-4" />
          {k.add}
        </button>
      </div>
      <Collapse show={help} gap={0}>
        <p className="max-w-prose text-muted">
          {k.intro.replace("{n}", String(SECONDS_TYPED))}
        </p>
      </Collapse>

      {tasks.length === 0 ? (
        <p className="rounded-[14px] border border-line bg-card p-4 text-muted">
          {k.empty}
        </p>
      ) : shown.length === 0 ? (
        <p className="rounded-[14px] border border-line bg-card p-4 text-muted">
          {k.noMatch}
        </p>
      ) : (
        <div className="rounded-[14px] border border-line bg-card">
          <div
            className={`hidden gap-3 border-b border-line px-4 py-3 text-sm text-muted md:grid ${COLS}`}
          >
            <span>{k.colTask}</span>
            <span>{k.colCounts}</span>
            <span>{k.colHours}</span>
            <span>{k.colUsed}</span>
            <span />
          </div>
          {groups.map((group) => (
            <section key={group.part}>
              <h3 className="flex items-center gap-2 border-b border-line bg-inset/60 px-4 py-2.5 text-xs font-semibold tracking-wide text-muted uppercase">
                {k.parts[group.part]}
                <span className="font-normal tabular-nums">
                  {group.items.length}
                </span>
              </h3>
              <ul>
                {group.items.map((task) => {
                  const used = usedIn(task.id);
                  const usedText =
                    used === 0
                      ? "—"
                      : used === 1
                        ? k.usedOne
                        : k.usedIn.replace("{n}", String(used));
                  const hours = hoursText(task, k.hoursUnit);
                  const usedButton = (extra: string) =>
                    used === 0 ? (
                      <span className={extra}>{usedText}</span>
                    ) : (
                      <button
                        type="button"
                        aria-expanded={usedOpen === task.id}
                        className={`${extra} inline-flex items-center gap-0.5 text-left font-semibold text-accent hover:underline`}
                        onClick={() =>
                          setUsedOpen((id) => (id === task.id ? null : task.id))
                        }
                      >
                        {usedText}
                        <ChevronRight aria-hidden className="size-4" />
                      </button>
                    );
                  return (
                    <li
                      key={task.id}
                      className={`grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-3 gap-y-0.5 border-b border-line px-4 py-3 last:border-b-0 ${COLS}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {(() => {
                          const Icon = taskIcon(task.name, task.part, task.icon);
                          return (
                            <span aria-hidden className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-inset text-muted">
                              <Icon className="size-[18px]" />
                            </span>
                          );
                        })()}
                        <button
                          type="button"
                          className="min-w-0 text-left font-bold hover:text-accent hover:underline"
                          onClick={() => setSheet(taskForm(task))}
                        >
                          {task.name}
                        </button>
                      </div>
                      <div className="col-start-2 row-span-2 row-start-1 md:col-start-5 md:row-span-1">
                        <RowMenu
                          label={`${k.editTitle}: ${task.name}`}
                          items={[
                            {
                              text: k.editTitle,
                              onClick: () => setSheet(taskForm(task)),
                            },
                            {
                              text: k.remove,
                              onClick: () => askDelete(task),
                              danger: true,
                            },
                          ]}
                        />
                      </div>
                      <p className="text-sm text-muted tabular-nums md:hidden">
                        {k.bases[task.basis]} · {hours} ·{" "}
                        {usedButton("text-sm")}
                      </p>
                      <span className="hidden md:block md:col-start-2 md:row-start-1">
                        <span className="inline-flex rounded-full bg-inset px-3 py-1 text-sm whitespace-nowrap">
                          {k.bases[task.basis]}
                        </span>
                      </span>
                      <span className="hidden font-semibold tabular-nums md:block md:col-start-3 md:row-start-1">
                        {hours}
                      </span>
                      <span className="hidden text-sm text-muted md:block md:col-start-4 md:row-start-1">
                        {usedButton("text-sm")}
                      </span>
                      {usedOpen === task.id ? (
                        <ul
                          className="col-span-full mt-2 flex flex-wrap gap-2"
                          aria-label={k.usedTitle}
                        >
                          {servicesOf(task.id).map((row) => (
                            <li key={row.key}>
                              <button
                                type="button"
                                className="rounded-full border border-line bg-inset px-3 py-1 text-sm font-semibold text-accent"
                                onClick={() => onOpenService?.(row.key)}
                              >
                                {serviceName(row)}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {sheet ? (
        <TaskSheet
          key={sheet.id ?? "new"}
          start={sheet}
          locked={sheet.id ? usedIn(sheet.id) > 0 : false}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            reload(k.saved);
          }}
          onDelete={
            sheet.id
              ? () => askDelete(tasks.find((x) => x.id === sheet.id)!)
              : undefined
          }
        />
      ) : null}

      <dialog
        tabIndex={-1}
        ref={confirm}
        className="confirm"
        aria-labelledby="task-delete-title"
        onCancel={onDialogCancel}
        onClose={() => setDeleting(null)}
      >
        {deleting ? (
          <>
            <h3 id="task-delete-title" className="text-xl">
              {k.delTitle.replace("{name}", deleting.name)}
            </h3>
            {usesDeleting > 0 ? (
              <>
                <p className="rounded-[10px] border border-warn-line bg-warn-soft p-3 text-sm text-warn-text">
                  {k.delUsed
                    .replace("{name}", deleting.name)
                    .replace("{n}", String(usesDeleting))}
                </p>
                <ul className="flex flex-col gap-1.5">
                  {usedBy.map((row) => (
                    <li
                      key={row.key}
                      className="flex items-center justify-between gap-3 rounded-[10px] bg-inset px-3 py-2"
                    >
                      <span className="font-semibold">{serviceName(row)}</span>
                      <button
                        type="button"
                        className="text-sm font-semibold text-accent underline underline-offset-2"
                        onClick={() => {
                          confirm.current?.close();
                          onOpenService?.(row.key);
                        }}
                      >
                        {k.open}
                      </button>
                    </li>
                  ))}
                </ul>
                {replacing ? (
                  sameKind.length === 0 ? (
                    <p className="text-sm text-muted">{k.noReplace}</p>
                  ) : (
                    <label className="flex flex-col gap-1.5">
                      <span className="text-sm text-muted">
                        {k.replaceHint}
                      </span>
                      <select
                        className="field"
                        value={withId}
                        onChange={(event) => setWithId(event.target.value)}
                      >
                        <option value="">{k.replacePick}</option>
                        {sameKind.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )
                ) : null}
              </>
            ) : (
              <p className="text-muted">{k.delBody}</p>
            )}
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                className="btn-ghost btn-compact"
                autoFocus
                onClick={() => closeDialog(confirm.current)}
              >
                {k.keep}
              </button>
              {usesDeleting > 0 ? (
                <>
                  {replacing ? (
                    <button
                      type="button"
                      className="btn btn-compact"
                      disabled={!withId || busy}
                      onClick={() => void doDelete(deleting, withId)}
                    >
                      {k.replaceAndDelete}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-ghost btn-compact"
                      onClick={() => setReplacing(true)}
                    >
                      {k.replaceWith}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost btn-compact !border-danger/30 !bg-danger/10 !text-danger"
                    disabled={busy}
                    onClick={() => void doDelete(deleting, null)}
                  >
                    {k.removeAndDelete}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-compact btn-danger"
                  disabled={busy}
                  onClick={() => void doDelete(deleting, null)}
                >
                  {k.confirm}
                </button>
              )}
            </div>
          </>
        ) : null}
      </dialog>
    </div>
  );
}

/** Add / edit one task, in a right side sheet. `onSaved` gets the saved task (the Edit service page adds it as a step). */
export function TaskSheet({
  start,
  locked,
  usedIn,
  onClose,
  onSaved,
  onDelete,
}: {
  start: TaskForm;
  /** How many services use this task (shown as a warning that a change applies to all of them). */
  usedIn?: number;
  /** A service uses this task: what it counts with cannot change. */
  locked: boolean;
  onClose: () => void;
  onSaved: (saved?: Task) => void;
  onDelete?: () => void;
}) {
  const { t } = useLanguage();
  const k = t.tasks;
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(start);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<keyof typeof k.errors | null>(null);
  useEffect(() => {
    openDialog(ref.current);
  }, []);

  const set = (patch: Partial<TaskForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setFailed(null);
  };
  const errors = checkTask(form);
  const shown = tried ? errors : {};
  const perSecond =
    form.basis === "second" ? storedHours("second", form.hours) : null;
  const hoursLabel =
    form.basis === "second"
      ? k.hoursSecond.replace("{n}", String(SECONDS_TYPED))
      : form.basis === "item"
        ? k.hoursItem
        : k.hoursOrder;

  async function save() {
    setTried(true);
    if (Object.keys(errors).length > 0) {
      requestAnimationFrame(() => {
        const first = ref.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"]',
        );
        shake(first ?? null);
        first?.focus({ preventScroll: true });
      });
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const payload = taskPayload(form);
      const { data, error } = await createClient().rpc("save_task", {
        p: payload,
      });
      if (error) setFailed(taskError(error));
      else
        onSaved(
          typeof data === "string" && payload.hours != null
            ? { id: data, name: payload.name, nameUr: payload.name_ur, part: payload.part, basis: payload.basis, hours: payload.hours, icon: payload.icon }
            : undefined,
        );
    } catch {
      setFailed("unknown");
    }
    setBusy(false);
  }

  const choice = <V extends string>(
    value: V,
    current: V,
    label: string,
    pick: (v: V) => void,
    disabled = false,
  ) => (
    <button
      key={value}
      type="button"
      aria-pressed={current === value}
      disabled={disabled}
      onClick={() => pick(value)}
      className={`inline-flex min-h-9 items-center rounded-lg px-3 text-sm whitespace-nowrap disabled:opacity-50 ${current === value ? "bg-card font-semibold shadow-sm" : "text-muted"}`}
    >
      {label}
    </button>
  );

  return (
    <dialog
      tabIndex={-1}
      ref={ref}
      className="sheet"
      aria-labelledby="task-sheet-title"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) =>
        event.target === ref.current && closeDialog(ref.current)
      }
    >
      <form
        className="flex min-h-full flex-col gap-5 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="task-sheet-title" className="text-xl">
            {form.id ? k.editTitle : k.addTitle}
          </h2>
          <button
            type="button"
            className="btn-icon min-h-11 text-muted"
            aria-label={k.close}
            onClick={() => closeDialog(ref.current)}
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{k.name}</span>
          <input
            className="field !bg-card"
            value={form.name}
            maxLength={60}
            aria-invalid={Boolean(shown.name)}
            onChange={(e) => set({ name: e.target.value })}
          />
          {shown.name ? (
            <span className="text-sm font-bold text-accent">
              {k.errors.name}
            </span>
          ) : null}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{k.nameUr}</span>
          <input
            className="field !bg-card"
            value={form.nameUr}
            maxLength={60}
            placeholder={form.name}
            onChange={(e) => set({ nameUr: e.target.value })}
          />
          <span className="text-xs text-muted">{k.nameUrHint}</span>
        </label>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold">{k.part}</legend>
          <SlideGroup
            kind="pill"
            active={form.part}
            className="inline-flex flex-wrap self-start rounded-[10px] bg-line/50 p-[3px]"
          >
            {TASK_PARTS.map((part) =>
              choice(part, form.part, k.parts[part], (v) => set({ part: v })),
            )}
          </SlideGroup>
        </fieldset>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold">{k.counts}</legend>
          <SlideGroup
            kind="pill"
            active={form.basis}
            className="inline-flex flex-wrap self-start rounded-[10px] bg-line/50 p-[3px]"
          >
            {TASK_BASES.map((basis) =>
              choice(
                basis,
                form.basis,
                k.bases[basis],
                (v) => set({ basis: v }),
                locked && basis !== form.basis,
              ),
            )}
          </SlideGroup>
          {locked ? (
            <span className="text-xs text-muted">{k.basisLocked}</span>
          ) : null}
        </fieldset>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">{hoursLabel}</span>
          <input
            className="field w-32 !bg-card tabular-nums"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={form.hours}
            aria-invalid={Boolean(shown.hours)}
            onChange={(e) => set({ hours: e.target.value })}
          />
          {perSecond != null ? (
            <span className="text-xs text-muted tabular-nums">
              {k.perSecond.replace("{n}", String(perSecond))}
            </span>
          ) : null}
          {shown.hours ? (
            <span className="text-sm font-bold text-accent">
              {k.errors.hours}
            </span>
          ) : null}
        </label>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-semibold">{k.icon}</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(TASK_ICONS) as TaskIconKey[]).map((key) => {
              const Icon = TASK_ICONS[key];
              const on = (isTaskIconKey(form.icon) ? form.icon : taskIconKey(form.name, form.part)) === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  aria-label={key}
                  onClick={() => set({ icon: key })}
                  className={`inline-flex size-11 items-center justify-center rounded-xl border ${on ? "border-btn bg-soft text-accent" : "border-line bg-card text-muted hover:bg-soft/50"}`}
                >
                  <Icon aria-hidden className="size-5" />
                </button>
              );
            })}
          </div>
        </fieldset>

        {usedIn != null && usedIn > 0 ? (
          <p className="rounded-[10px] border border-warn-line bg-warn-soft p-3 text-sm text-warn-text">
            {usedIn === 1 ? k.usedWarnOne : k.usedWarn.replace("{n}", String(usedIn))}
          </p>
        ) : null}

        <div role="status" className="empty:hidden">
          {failed ? (
            <p className="rounded-[10px] bg-soft p-3 text-sm font-semibold">
              {k.errors[failed]}
            </p>
          ) : null}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
          {onDelete ? (
            <button
              type="button"
              className="mr-auto min-h-11 text-sm font-semibold text-danger underline underline-offset-2"
              onClick={onDelete}
            >
              {k.remove}
            </button>
          ) : (
            <span className="mr-auto" />
          )}
          <button
            type="button"
            className="btn-ghost btn-compact"
            onClick={() => closeDialog(ref.current)}
          >
            {k.cancel}
          </button>
          <button
            type="submit"
            className="btn btn-compact"
            disabled={busy}
            aria-busy={busy}
          >
            {k.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
