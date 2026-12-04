"use client";

import { useEffect, useState } from "react";
import en from "@/lib/i18n/en";
import { useLanguage, type Language } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

/** A row of `service_types`. The Owner adds, hides and deletes these on the Rates page. */
export type Service = {
  key: string;
  label: string;
  name_ur: string | null;
  hint_en: string | null;
  hint_ur: string | null;
  unit: "second" | "each" | "minute";
  outputs: string[];
  sort: number;
  is_active: boolean;
  deleted_at: string | null;
};

export const SERVICE_COLUMNS = "key, label, name_ur, hint_en, hint_ur, unit, outputs, sort, is_active, deleted_at";

type BuiltIn = keyof typeof en.brief.services;

// One fetch per page load; the Rates page clears it after a save.
let shared: Promise<Service[]> | null = null;
const listeners = new Set<() => void>();

function load() {
  shared ??= Promise.resolve(createClient().from("service_types").select(SERVICE_COLUMNS).order("sort")).then(
    ({ data }) => (data ?? []) as Service[],
    () => [],
  );
  return shared;
}

/** Call after the Owner changes services, so every open list reloads. */
export function refreshServices() {
  shared = null;
  listeners.forEach((fn) => fn());
}

/** All services, deleted ones too (old orders still need their names). Null while loading. */
export function useServices(): Service[] | null {
  const [list, setList] = useState<Service[] | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    void load().then((rows) => live && setList(rows));
    const again = () => setRound((n) => n + 1);
    listeners.add(again);
    return () => {
      live = false;
      listeners.delete(again);
    };
  }, [round]);
  return list;
}

/** What new clients may pick: on, not deleted, "Something else" last. */
export const offered = (list: Service[]) =>
  list.filter((s) => s.is_active && !s.deleted_at).sort((a, b) => Number(a.key === "other") - Number(b.key === "other") || a.sort - b.sort);

export function nameOf(key: string, list: Service[] | null, language: Language, t: { brief: { services: Record<string, { name: string }> } }) {
  const row = list?.find((s) => s.key === key);
  if (row) return (language === "ur-Latn" && row.name_ur) || row.label;
  return t.brief.services[key as BuiltIn]?.name ?? key;
}

export function hintOf(service: Service, language: Language, t: { brief: { services: Record<string, { hint: string }> } }) {
  return (language === "ur-Latn" ? service.hint_ur || service.hint_en : service.hint_en) ?? t.brief.services[service.key as BuiltIn]?.hint ?? "";
}

/** (key) => name in the page language. */
export function useServiceName() {
  const list = useServices();
  const { language, t } = useLanguage();
  return (key: string) => nameOf(key, list, language, t);
}
