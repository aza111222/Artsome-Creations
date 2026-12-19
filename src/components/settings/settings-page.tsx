"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useLanguage } from "@/lib/i18n";
import type { RateRow } from "@/lib/rates";
import type { Costs } from "@/lib/service-form";
import type { SettingKey } from "@/lib/settings";
import type { Shift } from "@/lib/office";
import { AccessTab } from "./access-tab";
import { PaymentsTab, type MethodRow } from "./payments-tab";
import { RatesTab } from "./rates-tab";
import { TasksTab } from "./tasks-tab";
import { AddonsTab } from "./addons-tab";
import type { Addon } from "@/lib/addons";
import type { Task } from "@/lib/tasks";
import { SlideGroup } from "@/lib/motion";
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
  tasks,
  addons,
}: {
  rows: RateRow[] | null;
  settings: Record<SettingKey, boolean> | null;
  methods: MethodRow[] | null;
  shifts: Shift[] | null;
  costs: Costs | null;
  kharcha: { expenses: Expense[]; team: Member[]; cost: HourCost; staff: Staff[] } | null;
  tasks: Task[] | null;
  addons: Addon[] | null;
}) {
  const { t } = useLanguage();
  const section = sectionOf(usePathname());
  // Numbers count up once, only when the page opens on Services.
  const [opened, setOpened] = useState(section !== "services");
  // Services and Tasks share the Services section; the choice stays when the page reloads its data.
  const [view, setViewState] = useState<"services" | "tasks" | "addons">("services");
  // Also kept for the browser tab: a refresh that remounts the page (even an automatic one) brings you back to the same tab.
  const setView = (v: "services" | "tasks" | "addons") => {
    setViewState(v);
    try {
      window.sessionStorage.setItem("artsome.settings.view", v);
    } catch {}
  };
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem("artsome.settings.view");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount (the server render has no storage)
      if (saved === "tasks" || saved === "addons") setViewState(saved);
    } catch {}
  }, []);
  // A service picked from the Tasks tab: go to Services and open its panel.
  const [openKey, setOpenKey] = useState<string | null>(null);
  // While a service is open in its full-page editor, the section title and Services | Tasks switch step aside.
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const home = () => setView("services");
    window.addEventListener("settings:services-home", home);
    return () => window.removeEventListener("settings:services-home", home);
  }, []);

  if (!rows || !settings || !methods || !shifts || !costs || !kharcha || !tasks || !addons)
    return (
      <p role="alert" className="text-muted">
        {t.rates.loadFailed}
      </p>
    );

  const panes: Record<SettingsSection, ReactNode> = {
    // Fresh table whenever the saved rates or services change.
    services: (
      <>
        <SlideGroup kind="pill" active={view} className={`${editing ? "!hidden" : "inline-flex"} self-start rounded-[10px] bg-line/50 p-[3px]`}>
          {(["services", "tasks", "addons"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`inline-flex min-h-9 items-center rounded-lg px-4 text-sm whitespace-nowrap ${view === v ? "bg-card font-semibold shadow-sm" : "text-muted"}`}
            >
              {v === "services" ? t.tasks.tabServices : v === "tasks" ? t.tasks.tabTasks : t.tasks.tabAddons}
            </button>
          ))}
        </SlideGroup>
        {/* Both stay mounted, so unsaved prices survive a look at Tasks. */}
        <div hidden={view !== "services"}>
          <RatesTab
            key={JSON.stringify(rows)}
            rows={rows}
            costs={costs}
            tasks={tasks}
            intro={!opened}
            onIntroDone={() => setOpened(true)}
            openKey={openKey}
            onOpened={() => setOpenKey(null)}
            onEditing={setEditing}
          />
        </div>
        <div hidden={view !== "tasks"}>
          <TasksTab
            tasks={tasks}
            rows={rows}
            onOpenService={(key) => {
              setView("services");
              setOpenKey(key);
            }}
          />
        </div>
        <div hidden={view !== "addons"}>
          <AddonsTab addons={addons} tasks={tasks} costs={costs} />
        </div>
      </>
    ),
    shifts: <ShiftsTab shifts={shifts} cost={kharcha.cost} />,
    costs: <CostsTab {...kharcha} shifts={shifts} />,
    payments: <PaymentsTab methods={methods} />,
    access: <AccessTab settings={settings} />,
  };

  return (
    <div className={`mx-auto flex flex-col gap-4 ${section === "services" ? (editing ? "max-w-6xl" : "max-w-5xl") : "max-w-4xl"}`}>
      {/* All stay mounted so unsaved rates survive a look at another section. */}
      {SETTINGS_SECTIONS.map((key) => (
        // "enter" replays its fade each time a section is shown again.
        <div key={key} hidden={key !== section} className="enter flex flex-col gap-4">
          {key === "services" && editing ? null : <h2 className="text-xl">{t.settings.sections[key].title}</h2>}
          {panes[key]}
        </div>
      ))}
    </div>
  );
}
