"use client";

import { useSyncExternalStore } from "react";

export const PREFERENCE_KEYS = {
  language: "artsome.language",
  theme: "artsome.theme",
  listHidden: "artsome.list-hidden",
  sidebarCollapsed: "artsome.sidebar-collapsed",
  role: "artsome.role",
  leadsView: "artsome.leads-view",
} as const;

type Key = (typeof PREFERENCE_KEYS)[keyof typeof PREFERENCE_KEYS];

const listeners = new Set<() => void>();
// Keeps choices working for this visit when browser storage is blocked.
const memory = new Map<Key, string>();

function read(key: Key): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: Key, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function usePreference(key: Key) {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
}
