import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { SettingsLoading } from "@/components/settings/settings-skeleton";
import type { MethodRow } from "@/components/settings/payments-tab";
import { SettingsPage } from "@/components/settings/settings-page";
import type { RateRow, WorkStepPer } from "@/lib/rates";
import type { Task, TaskBasis, TaskPart } from "@/lib/tasks";
import type { Expense, HourCost, Member } from "@/lib/costs";
import { toSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

/**
 * Loads once for every section, so moving between sections is instant
 * and unsaved rates survive a look at another section.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Suspense fallback={<SettingsLoading />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const { data: session } = await supabase.from("session_roles").select("role_key").eq("user_id", auth?.claims?.sub ?? "").maybeSingle();
  // Only the Owner opens Studio settings. The database refuses anyone else too.
  if (session?.role_key !== "owner") redirect("/dashboard");

  const [types, rates, floors, settings, methods, shifts, hoursRows, steps, workSteps, addons, costs, expenses, team, hourCost, users, numbers, taskRows, exampleRows, addonRows] = await Promise.all([
    supabase.from("service_types").select("key, unit, sort, label, name_ur, hint_en, is_active, outputs").is("deleted_at", null).order("sort"),
    supabase.from("service_rates").select("service_key, price_low, price_high, price_low_pkr, price_high_pkr, price_order, price_order_pkr"),
    supabase.from("service_rate_floors").select("service_key, price_min, price_min_pkr, price_min_order, price_min_order_pkr"),
    supabase.from("studio_settings").select("key, enabled"),
    supabase
      .from("payment_methods")
      .select("id, kind, provider, account_title, account_number, currency, auto_confirm, qr_path, enabled")
      .order("sort"),
    supabase.from("studio_shifts").select("id, name, start_hour, hours, break_hours, days, sort").order("sort"),
    supabase.from("service_production_hours").select("service_key, hours_per_unit, fixed_order_hours, revision_buffer_pct"),
    supabase.from("service_package_steps").select("service_key, min_qty, pct").order("min_qty"),
    supabase.from("service_work_steps").select("service_key, task_id, name, name_ur, hours, per").order("sort"),
    supabase.from("service_addons").select("service_key, sort, name, hours, anim_pct, price, min_price, price_pkr, min_price_pkr").order("sort"),
    supabase.from("studio_costs").select("key, value"),
    supabase.from("studio_expenses").select("id, name, kind, amount, currency, every").order("created_at"),
    supabase
      .from("team_costs")
      .select("id, profile_id, name, job, pay_type, salary_pkr, is_artist, shift_id, work_hours, work_break, days_per_week, contract_until")
      .order("created_at"),
    supabase.rpc("studio_hour_cost"),
    supabase.rpc("admin_list_users"),
    supabase.from("studio_numbers").select("key, value").in("key", ["team_hours_per_day", "target_profit_pct", "lowest_profit_pct", "revision_buffer_pct", "difficulty_medium_x", "difficulty_hard_x"]),
    supabase.from("service_tasks").select("id, name, name_ur, part, basis, hours, icon").order("sort"),
    supabase.from("service_difficulty_examples").select("service_key, part, simple, medium, hard"),
    // Add-ons are new: if the table is not there yet, the page still works without them.
    supabase.from("studio_addons").select("id, name, name_ur, steps, price, min_price, price_pkr, min_price_pkr").order("sort"),
  ]);
  if (types.error || rates.error || floors.error || settings.error || methods.error || shifts.error || hoursRows.error || steps.error || workSteps.error || addons.error || costs.error || expenses.error || team.error || hourCost.error || taskRows.error || exampleRows.error)
    return <SettingsPage rows={null} settings={null} methods={null} shifts={null} costs={null} kharcha={null} tasks={null} addons={null} />;

  const studioNumber = (key: string) => {
    const v = numbers.data?.find((n) => n.key === key)?.value;
    return v == null ? null : Number(v);
  };
  const rows: RateRow[] = types.data.map((t) => {
    const hoursRow = hoursRows.data.find((h) => h.service_key === t.key);
    const rate = rates.data.find((r) => r.service_key === t.key);
    const floor = floors.data.find((f) => f.service_key === t.key);
    const num = (v: unknown) => (v == null ? null : Number(v));
    return {
      key: t.key,
      unit: t.unit as RateRow["unit"],
      low: Number(rate?.price_low ?? 0),
      high: Number(rate?.price_high ?? 0),
      min: Number(floor?.price_min ?? 0),
      pkr:
        rate?.price_low_pkr != null
          ? { low: Number(rate.price_low_pkr), high: Number(rate.price_high_pkr), min: Number(floor?.price_min_pkr ?? 0) }
          : null,
      order: rate?.price_order != null ? { price: Number(rate.price_order), min: Number(floor?.price_min_order ?? 0) } : null,
      pkrOrder: rate?.price_order_pkr != null ? { price: Number(rate.price_order_pkr), min: Number(floor?.price_min_order_pkr ?? 0) } : null,
      label: t.label,
      nameUr: t.name_ur,
      hint: t.hint_en,
      active: t.is_active,
      outputs: t.outputs ?? [],
      hours: Number(hoursRow?.hours_per_unit ?? 0),
      orderHours: Number(hoursRow?.fixed_order_hours ?? 0),
      bufferPct: num(hoursRow?.revision_buffer_pct),
      steps: steps.data.filter((s) => s.service_key === t.key).map((s) => ({ qty: Number(s.min_qty), pct: Number(s.pct) })),
      workSteps: workSteps.data
        .filter((w) => w.service_key === t.key)
        .map((w) => ({
          taskId: w.task_id,
          name: w.name,
          nameUr: w.name_ur,
          hours: Number(w.hours),
          per: w.per as WorkStepPer,
        })),
      examples: Object.fromEntries(
        (exampleRows.data ?? [])
          .filter((e) => e.service_key === t.key)
          .map((e) => [e.part, { simple: e.simple, medium: e.medium, hard: e.hard }]),
      ),
      addons: addons.data
        .filter((a) => a.service_key === t.key)
        .map((a) => ({
          name: a.name,
          hours: Number(a.hours),
          animPct: Number(a.anim_pct),
          usd: { price: Number(a.price), min: Number(a.min_price) },
          pkr: a.price_pkr == null ? null : { price: Number(a.price_pkr), min: Number(a.min_price_pkr) },
        })),
    };
  });
  const tasks: Task[] = taskRows.data.map((x) => ({
    id: x.id,
    name: x.name,
    nameUr: x.name_ur,
    part: x.part as TaskPart,
    basis: x.basis as TaskBasis,
    hours: Number(x.hours),
    icon: x.icon ?? null,
  }));
  const cost = (key: string) => {
    const v = costs.data.find((c) => c.key === key)?.value;
    return v == null ? null : Number(v);
  };
  const num = (v: unknown) => (v == null ? null : Number(v));
  const cost1 = hourCost.data as HourCost;
  const kharcha = {
    expenses: expenses.data.map((e) => ({ ...e, amount: Number(e.amount) })) as Expense[],
    team: team.data.map((m) => ({ ...m, salary_pkr: num(m.salary_pkr), work_hours: num(m.work_hours), work_break: num(m.work_break), days_per_week: num(m.days_per_week) })) as Member[],
    cost: cost1,
    // Staff to pick from (anyone with a role other than client); the list is optional.
    staff: ((users.data ?? []) as { id: string; display_name: string; roles: string[] | null }[])
      .filter((u) => (u.roles ?? []).some((r) => r !== "client"))
      .map((u) => ({ id: u.id, name: u.display_name })),
  };
  return (
    <SettingsPage
      rows={rows}
      settings={toSettings(settings.data)}
      methods={methods.data as MethodRow[]}
      shifts={shifts.data.map((s) => ({ id: s.id, name: s.name, start: num(s.start_hour) ?? 0, hours: num(s.hours) ?? 0, break_hours: num(s.break_hours) ?? 0, days: num(s.days) ?? 63 }))}
      // Once the team has an artist, the hour cost comes from Kharcha; the old typed number is only a fallback.
      costs={{
        perHour: cost1.per_hour ?? cost("cost_per_hour_pkr"),
        manualPerHour: cost("cost_per_hour_pkr"),
        fromTeam: cost1.per_hour != null,
        studioPart: cost1.studio_part,
        usdRate: cost("usd_rate"),
        markup: cost("abroad_markup_pct"),
        targetProfit: studioNumber("target_profit_pct"),
        lowestProfit: studioNumber("lowest_profit_pct"),
        revisionPct: studioNumber("revision_buffer_pct"),
        difficultyMedium: studioNumber("difficulty_medium_x"),
        difficultyHard: studioNumber("difficulty_hard_x"),
      }}
      kharcha={kharcha}
      tasks={tasks}
      addons={(addonRows.data ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        nameUr: a.name_ur,
        steps: (a.steps ?? []) as string[],
        usd: a.price == null ? null : { price: Number(a.price), min: Number(a.min_price ?? 0) },
        pkr: a.price_pkr == null ? null : { price: Number(a.price_pkr), min: Number(a.min_price_pkr ?? 0) },
      }))}
    />
  );
}

