"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, Layers, Receipt, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { SETTINGS_SECTIONS, type SettingsSection } from "@/lib/settings-sections";


const ICONS: Record<SettingsSection, LucideIcon> = { services: Layers, shifts: Clock, costs: Receipt, payments: Wallet, access: ShieldCheck };

/** Studio settings sections: the second sidebar on desktop (same row style as the main menu). */
export function SettingsNav({
  onNavigate,
  className = "enter flex h-full w-full flex-col gap-1 overflow-y-auto p-3 md:w-[299px]",
}: {
  onNavigate?: () => void;
  /** The phone menu sheet scrolls the whole level, so there the list must not scroll or shrink by itself. */
  className?: string;
}) {
  const { t } = useLanguage();
  const pathname = usePathname();
  return (
    <nav aria-label={t.nav.settings} className={className}>
      {SETTINGS_SECTIONS.map((key) => {
        const Icon = ICONS[key];
        const href = `/settings/${key}`;
        const on = pathname === href;
        // Plain /settings shows Services on a computer (lit there), and only the list on a phone (nothing lit).
        const start = pathname === "/settings" && key === "services";
        const item = t.settings.sections[key];
        return (
          <Link
            key={key}
            href={href}
            aria-current={on ? "page" : undefined}
            onClick={() => {
              onNavigate?.();
              // Already on Services (maybe inside a service): go back to its list.
              if (key === "services" && (pathname === href || pathname === "/settings")) window.dispatchEvent(new Event("settings:services-home"));
            }}
            className={`nav-item flex-none !items-start py-2.5 ${start ? "md:bg-soft md:!text-accent" : ""}`}
          >
            <Icon aria-hidden className="mt-0.5 size-5 flex-none" />
            <span className="flex min-w-0 flex-col">
              <span className="font-semibold">{item.title}</span>
              <span className="text-sm font-normal text-muted">{item.hint}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
