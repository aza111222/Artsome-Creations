"use client";

import { createContext, useContext } from "react";
import type { Currency } from "@/lib/order";

/** The currency of the lead, quote or order on screen. Everything inside formats money in it. */
export const CurrencyContext = createContext<Currency>("USD");

export const useCurrency = () => useContext(CurrencyContext);

/** "USD 1,234.50" or "Rs 6,000" (rupees show decimals only when there are some). */
export function formatMoney(n: number, currency: Currency = "USD"): string {
  if (currency === "PKR") return `Rs ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `USD ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** money(n) in the current currency. */
export function useMoney() {
  const currency = useCurrency();
  return (n: number) => formatMoney(n, currency);
}

/** Replaces {cur} in a label with the current currency code. */
export function useCur() {
  const currency = useCurrency();
  return (text: string) => text.replace("{cur}", currency);
}
