"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useLanguage } from "@/lib/i18n";
import type { Currency } from "@/lib/order";
import type { RateRow } from "@/lib/rates";
import type { Costs } from "@/lib/service-form";
import type { SettingKey } from "@/lib/settings";
import type { Shift } from "@/lib/office";
import { AccessTab } from "./access-tab";
import { PaymentsTab, type MethodRow } from "./payments-tab";
import { RatesTab } from "./rates-tab";
import { CostsTab, type Staff } from "./costs-tab";
import type { Expense, HourCost, Member } from "@/lib/costs";
import { ShiftsTab } from "./shifts-tab";
import { toast } from "@/lib/motion";
import { SETTINGS_SECTIONS, sectionOf, type SettingsSection } from "@/lib/settings-sections";

export function SettingsPage({
  rows,
  settings,
  methods,
  shifts,
  costs,
  kharcha,
  teamHoursPerDay,
}: {
  rows: RateRow[] | null;
  settings: Record<SettingKey, boolean> | null;
  methods: MethodRow[] | null;
  shifts: Shift[] | null;
  costs: Costs | null;
  kharcha: { expenses: Expense[]; team: Member[]; cost: HourCost; staff: Staff[] } | null;
  teamHoursPerDay: number | null;
}) {
  const { t } = useLanguage();
  const section = sectionOf(usePathname());
  // Kept here: the table below starts fresh after a save, but the chosen list stays.
  const [cur, setCur] = useState<Currency>("PKR");
  // Numbers count up once, only when the page opens on Services.
  const [opened, setOpened] = useState(section !== "services");

  if (!rows || !settings || !methods || !shifts || !costs || !kharcha)
    return (
      <p role="alert" className="text-muted">
        {t.rates.loadFailed}
      </p>
    );

  const panes: Record<SettingsSection, ReactNode> = {
    // Fresh table whenever the saved rates or services change.
    services: (
      <RatesTab
        key={JSON.stringify(rows)}
        rows={rows}
        costs={costs}
        cur={cur}
        setCur={setCur}
        intro={!opened}
        onIntroDone={() => setOpened(true)}
        teamHoursPerDay={teamHoursPerDay}
      />
    ),
    shifts: <ShiftsTab shifts={shifts} cost={kharcha.cost} />,
    costs: <CostsTab {...kharcha} shifts={shifts} />,
    payments: <PaymentsTab methods={methods} />,
    access: <AccessTab settings={settings} />,
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      {/* All stay mounted so unsaved rates survive a look at another section. */}
      {SETTINGS_SECTIONS.map((key) => (
        // "enter" replays its fade each time a section is shown again.
        <div key={key} hidden={key !== section} className="enter flex flex-col gap-4">
          <h2 className="text-xl">{t.settings.sections[key].title}</h2>
          {panes[key]}
        </div>
      ))}
    </div>
  );
}
