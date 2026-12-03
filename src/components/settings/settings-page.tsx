"use client";

import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import type { RateRow } from "@/lib/rates";
import type { SettingKey } from "@/lib/settings";
import { AccessTab } from "./access-tab";
import { RatesTab } from "./rates-tab";

export function SettingsPage({ rows, settings }: { rows: RateRow[] | null; settings: Record<SettingKey, boolean> | null }) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<"rates" | "access">("rates");

  if (!rows || !settings) return <p role="alert" className="text-muted">{t.rates.loadFailed}</p>;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex gap-7 border-b border-line">
        {(["rates", "access"] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={tab === item}
            className="-mb-px min-h-11 border-b-2 border-transparent font-bold text-muted aria-pressed:border-btn aria-pressed:text-accent"
            onClick={() => setTab(item)}
          >
            {item === "rates" ? t.settings.tabRates : t.settings.tabAccess}
          </button>
        ))}
      </div>
      {/* Both stay mounted so unsaved rates survive a look at Access. */}
      <div hidden={tab !== "rates"}>
        <RatesTab rows={rows} />
      </div>
      <div hidden={tab !== "access"}>
        <AccessTab settings={settings} />
      </div>
    </div>
  );
}
