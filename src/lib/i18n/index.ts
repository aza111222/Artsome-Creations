"use client";

import { PREFERENCE_KEYS, usePreference, writePreference } from "@/lib/preferences";
import en from "./en";
import urLatn from "./ur-latn";

export const dictionaries = { en, "ur-Latn": urLatn };
export type Language = keyof typeof dictionaries;

export function useLanguage() {
  const language: Language = usePreference(PREFERENCE_KEYS.language) === "ur-Latn" ? "ur-Latn" : "en";
  return {
    language,
    t: dictionaries[language],
    toggleLanguage: () => writePreference(PREFERENCE_KEYS.language, language === "en" ? "ur-Latn" : "en"),
  };
}
