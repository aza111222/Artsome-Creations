"use client";

import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import type { Currency } from "@/lib/order";
import type { RateRow } from "@/lib/rates";
import type { Costs } from "@/lib/service-form";
import type { SettingKey } from "@/lib/settings";
import { AccessTab } from "./access-tab";
import { PaymentsTab, type Hours, type MethodRow } from "./payments-tab";
import { RatesTab } from "./rates-tab";
import { SlideGroup } from "@/lib/motion";

export function SettingsPage({
  rows,
  settings,
  methods,
  hours,
  costs,
}: {
  rows: RateRow[] | null;
  settings: Record<SettingKey, boolean> | null;
  methods: MethodRow[] | null;
  hours: Hours | null;
  costs: Costs | null;
}) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<"rates" | "payments" | "access">("rates");
  // Kept here: the table below starts fresh after a save, but the chosen list stays.
  const [cur, setCur] = useState<Currency>("PKR");
  // Numbers count up when the page opens, once; not again after a save or a tab switch.
  const [opened, setOpened] = useState(false);

  if (!rows || !settings || !methods || !hours || !costs)
    return (
      <p role="alert" className="text-muted">
        {t.rates.loadFailed}
      </p>
    );

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <SlideGroup
        kind="line"
        active={tab}
        className="flex gap-7 border-b border-line"
      >
        {(["rates", "payments", "access"] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={tab === item}
            className="-mb-px min-h-11 border-b-2 border-transparent font-bold text-muted aria-pressed:border-btn aria-pressed:text-accent"
            onClick={() => {
              setTab(item);
              setOpened(true);
            }}
          >
            {item === "rates"
              ? t.settings.tabRates
              : item === "payments"
                ? t.settings.tabPayments
                : t.settings.tabAccess}
          </button>
        ))}
      </SlideGroup>
      {/* Both stay mounted so unsaved rates survive a look at Access. */}
      <div hidden={tab !== "rates"}>
        {/* Fresh table whenever the saved rates or services change. */}
        <RatesTab
          key={JSON.stringify(rows)}
          rows={rows}
          costs={costs}
          cur={cur}
          setCur={setCur}
          intro={!opened}
          onIntroDone={() => setOpened(true)}
        />
      </div>
      <div hidden={tab !== "payments"}>
        <PaymentsTab methods={methods} hours={hours} />
      </div>
      <div hidden={tab !== "access"}>
        <AccessTab settings={settings} />
      </div>
    </div>
  );
}
