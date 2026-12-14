import { parseMoney } from "@/lib/rates";

/** What a task counts with: every second of video, every item (piece or minute), or once per order. */
export type TaskBasis = "second" | "item" | "order";
export type TaskPart = "character" | "background" | "overall";

/** One piece of work in the Tasks library. `hours` is per second / per item, or once for "order". */
export type Task = {
  id: string;
  name: string;
  nameUr: string | null;
  part: TaskPart;
  basis: TaskBasis;
  hours: number;
  /** A key of the icon library (src/lib/task-icons.ts); null = picked from the name / Part. */
  icon?: string | null;
};

/** The Owner types hours for a video of this many seconds; the app works out the hours of one second. */
export const SECONDS_TYPED = 10;

export const TASK_PARTS: TaskPart[] = ["character", "background", "overall"];
export const TASK_BASES: TaskBasis[] = ["second", "item", "order"];

/** The task form, as typed. `hours` is what the Owner sees: for 10 seconds, for one item, or once. */
export type TaskForm = { id: string | null; name: string; nameUr: string; part: TaskPart; basis: TaskBasis; hours: string; icon: string | null };
export type TaskError = "name" | "hours";

export const emptyTask = (): TaskForm => ({ id: null, name: "", nameUr: "", part: "overall", basis: "second", hours: "", icon: null });

const round2 = (n: number) => Math.round(n * 100) / 100;
const roundTyped = (n: number) => Math.round(n * 10000) / 10000;

/** Stored hours (per second) to what the form shows (for 10 seconds). */
export const typedHours = (task: Pick<Task, "basis" | "hours">): string => String(task.basis === "second" ? roundTyped(task.hours * SECONDS_TYPED) : task.hours);

export const taskForm = (task: Task): TaskForm => ({
  id: task.id,
  name: task.name,
  nameUr: task.nameUr ?? "",
  part: task.part,
  basis: task.basis,
  hours: typedHours(task),
  icon: task.icon ?? null,
});

/** Hours to store: typed ÷ 10 for a per-second task. Null when the number is not allowed. */
export function storedHours(basis: TaskBasis, typed: string): number | null {
  const n = parseMoney(typed);
  if (n === null || n <= 0) return null;
  if (basis !== "second") return n <= 1000 ? n : null;
  // Per-second hours keep two decimals, so the typed hours may have one.
  const scaled = Math.round(n * 100) / SECONDS_TYPED;
  const perSecond = Math.round(scaled) / 100;
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-9 || Math.abs(scaled - Math.round(scaled)) > 1e-9) return null;
  return perSecond > 0 && perSecond <= 1000 ? perSecond : null;
}

export function checkTask(form: TaskForm): Partial<Record<TaskError, true>> {
  const errors: Partial<Record<TaskError, true>> = {};
  if (!form.name.trim() || form.name.trim().length > 60 || form.nameUr.trim().length > 60) errors.name = true;
  if (storedHours(form.basis, form.hours) === null) errors.hours = true;
  return errors;
}

/** What save_task takes. Only call after checkTask is empty. */
export function taskPayload(form: TaskForm) {
  return {
    id: form.id,
    name: form.name.trim(),
    name_ur: form.nameUr.trim() || null,
    part: form.part,
    basis: form.basis,
    hours: storedHours(form.basis, form.hours),
    icon: form.icon,
  };
}

/** A service sold per second uses second tasks; per item or per minute uses item tasks. Once-per-order tasks fit every service. */
export function basisFor(unit: "second" | "each" | "minute"): Exclude<TaskBasis, "order"> {
  return unit === "second" ? "second" : "item";
}

/** "0.8 h per second" style text parts: the number and its short unit. */
export function hoursText(task: Pick<Task, "basis" | "hours">, unitShort: { second: string; item: string }): string {
  const n = String(round2(task.hours));
  return `${n} h${task.basis === "order" ? "" : unitShort[task.basis]}`;
}

export function taskError(error: { message?: string }) {
  const known = ["not_allowed", "task_name_taken", "task_basis_in_use", "task_in_use", "task_replace_basis", "task_replace_same", "invalid_task", "task_not_found"] as const;
  return known.find((key) => error.message?.includes(key)) ?? "unknown";
}
