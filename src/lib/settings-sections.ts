/** Studio settings sections, in sidebar order. Each has its own address: /settings/<key>. */
export const SETTINGS_SECTIONS = ["services", "shifts", "costs", "payments", "access"] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/** Which section an address shows. Plain /settings shows the first one on a computer. */
export function sectionOf(pathname: string): SettingsSection {
  const key = pathname.split("/")[2];
  return (SETTINGS_SECTIONS as readonly string[]).includes(key) ? (key as SettingsSection) : "services";
}
