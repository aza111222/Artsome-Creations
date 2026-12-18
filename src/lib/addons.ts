import { parseMoney } from "@/lib/rates";

/** An add-on the studio sells on top of a service ("Extra character"): the steps it covers and one price. */
export type Addon = {
  id: string;
  name: string;
  nameUr: string | null;
  /** Ids of the Tasks (production steps) it covers; for the Salesperson to read, not to price from. */
  steps: string[];
  usd: { price: number; min: number } | null;
  pkr: { price: number; min: number } | null;
};

export type AddonForm = { id: string | null; name: string; nameUr: string; steps: string[]; pkr: string; min: string };
export type AddonError = "name" | "price";

export const emptyAddon = (): AddonForm => ({ id: null, name: "", nameUr: "", steps: [], pkr: "", min: "" });

export const addonForm = (a: Addon): AddonForm => ({
  id: a.id,
  name: a.name,
  nameUr: a.nameUr ?? "",
  steps: a.steps,
  pkr: a.pkr ? String(a.pkr.price) : "",
  min: a.pkr ? String(a.pkr.min) : "",
});

export function checkAddon(f: AddonForm): Partial<Record<AddonError, true>> {
  const errors: Partial<Record<AddonError, true>> = {};
  if (!f.name.trim() || f.name.trim().length > 60 || f.nameUr.trim().length > 60) errors.name = true;
  const price = parseMoney(f.pkr);
  const min = parseMoney(f.min);
  if (price === null || min === null || price <= 0 || min < 0 || min > price || price > 100_000_000) errors.price = true;
  return errors;
}

/** USD from PKR: plus the abroad %, at the dollar rate, rounded up to a whole dollar. Null when not set up. */
export function usdFrom(pkr: number | null, costs: { usdRate: number | null; markup: number | null }): number | null {
  if (pkr == null || !costs.usdRate || costs.markup == null) return null;
  return Math.ceil(Math.round((pkr * (100 + costs.markup)) / costs.usdRate) / 100);
}

/** What save_studio_addon takes. Only call after checkAddon is empty. */
export function addonPayload(f: AddonForm, costs: { usdRate: number | null; markup: number | null }) {
  const price = parseMoney(f.pkr);
  const min = parseMoney(f.min);
  const dollars = usdFrom(price, costs);
  const dollarsMin = usdFrom(min, costs);
  return {
    id: f.id,
    name: f.name.trim(),
    name_ur: f.nameUr.trim() || null,
    steps: f.steps,
    price: dollars,
    min: dollars != null ? Math.min(dollarsMin ?? dollars, dollars) : null,
    price_pkr: price,
    min_pkr: min,
  };
}

export function addonError(error: { message?: string }) {
  const known = ["not_allowed", "addon_name_taken", "invalid_addon", "addon_not_found"] as const;
  return known.find((key) => error.message?.includes(key)) ?? "unknown";
}
