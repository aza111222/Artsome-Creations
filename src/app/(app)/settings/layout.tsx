import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { SettingsLoading } from "@/components/settings/settings-skeleton";
import type { MethodRow } from "@/components/settings/payments-tab";
import { SettingsPage } from "@/components/settings/settings-page";
import type { RateRow } from "@/lib/rates";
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

  const [types, rates, floors, settings, methods, numbers, hoursRows, steps, costs] = await Promise.all([
    supabase.from("service_types").select("key, unit, sort, label, name_ur, hint_en, is_active, outputs").is("deleted_at", null).order("sort"),
    supabase.from("service_rates").select("service_key, price_low, price_high, price_low_pkr, price_high_pkr"),
    supabase.from("service_rate_floors").select("service_key, price_min, price_min_pkr"),
    supabase.from("studio_settings").select("key, enabled"),
    supabase
      .from("payment_methods")
      .select("id, kind, provider, account_title, account_number, currency, auto_confirm, qr_path, enabled")
      .order("sort"),
    supabase.from("studio_numbers").select("key, value").in("key", ["work_start_hour", "work_end_hour", "work_days"]),
    supabase.from("service_production_hours").select("service_key, hours_per_unit"),
    supabase.from("service_package_steps").select("service_key, min_qty, pct").order("min_qty"),
    supabase.from("studio_costs").select("key, value"),
  ]);
  if (types.error || rates.error || floors.error || settings.error || methods.error || numbers.error || hoursRows.error || steps.error || costs.error)
    return <SettingsPage rows={null} settings={null} methods={null} hours={null} costs={null} />;

  const rate = new Map(rates.data.map((r) => [r.service_key, r]));
  const floor = new Map(floors.data.map((f) => [f.service_key, f]));
  const rows: RateRow[] = types.data.map((t) => ({
    key: t.key,
    unit: t.unit as RateRow["unit"],
    low: Number(rate.get(t.key)?.price_low ?? 0),
    high: Number(rate.get(t.key)?.price_high ?? 0),
    min: Number(floor.get(t.key)?.price_min ?? 0),
    pkr:
      rate.get(t.key)?.price_low_pkr != null
        ? { low: Number(rate.get(t.key)!.price_low_pkr), high: Number(rate.get(t.key)!.price_high_pkr), min: Number(floor.get(t.key)?.price_min_pkr ?? 0) }
        : null,
    label: t.label,
    nameUr: t.name_ur,
    hint: t.hint_en,
    active: t.is_active,
    outputs: t.outputs ?? [],
    hours: Number(hoursRows.data.find((h) => h.service_key === t.key)?.hours_per_unit ?? 0),
    steps: steps.data.filter((s) => s.service_key === t.key).map((s) => ({ qty: Number(s.min_qty), pct: Number(s.pct) })),
  }));
  const cost = (key: string) => {
    const v = costs.data.find((c) => c.key === key)?.value;
    return v == null ? null : Number(v);
  };
  const n = (key: string, fallback: number) => Number(numbers.data.find((x) => x.key === key)?.value ?? fallback);
  return (
    <SettingsPage
      rows={rows}
      settings={toSettings(settings.data)}
      methods={methods.data as MethodRow[]}
      hours={{ start: n("work_start_hour", 10), end: n("work_end_hour", 19), days: n("work_days", 63) }}
      costs={{ perHour: cost("cost_per_hour_pkr"), usdRate: cost("usd_rate"), markup: cost("abroad_markup_pct") }}
    />
  );
}
