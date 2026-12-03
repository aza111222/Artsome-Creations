/** On/off switches only the Owner changes (Studio settings > Access). */
export const SETTING_KEYS = ["sales_lead_sees_min", "admin_sees_min"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** Missing rows count as off, the same as the database. */
export function toSettings(rows: { key: string; enabled: boolean }[]): Record<SettingKey, boolean> {
  const on = new Map(rows.map((row) => [row.key, row.enabled]));
  return Object.fromEntries(SETTING_KEYS.map((key) => [key, on.get(key) ?? false])) as Record<SettingKey, boolean>;
}
