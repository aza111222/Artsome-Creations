"use client";

import { usePathname } from "next/navigation";
import { SettingsSkeleton } from "@/components/skeleton/skeleton";
import { sectionOf } from "@/lib/settings-sections";

/** Loading boxes for whichever settings section the address shows. */
export function SettingsLoading() {
  return <SettingsSkeleton section={sectionOf(usePathname())} />;
}
