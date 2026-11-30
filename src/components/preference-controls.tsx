"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n";
import { PREFERENCE_KEYS, writePreference } from "@/lib/preferences";
import { toggleTheme, type Theme } from "@/lib/theme";

function flipTheme() {
  const device: Theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const saved = document.documentElement.dataset.theme as Theme | undefined;
  const { next, stored } = toggleTheme(saved ?? device, device);
  if (stored) document.documentElement.dataset.theme = next;
  else delete document.documentElement.dataset.theme;
  writePreference(PREFERENCE_KEYS.theme, stored);
}

// Language names are shown in their own language, so they are not translated.
const LANGUAGES = [
  { code: "en", short: "EN", name: "English" },
  { code: "ur-Latn", short: "UR", name: "Roman Urdu" },
] as const;

export function PreferenceControls() {
  const { language, t, setLanguage } = useLanguage();

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <div className="flex items-center gap-2">
      <div role="group" aria-label={t.common.language} className="relative grid h-11 grid-cols-2 rounded-full bg-line/55 p-1">
        {/* Highlight slides under the chosen language. */}
        <span
          aria-hidden
          className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-pill shadow-sm transition-transform duration-[220ms] ${
            language === "en" ? "" : "translate-x-full"
          }`}
        />
        {LANGUAGES.map(({ code, short, name }) => (
          <button
            key={code}
            type="button"
            lang={code}
            aria-label={name}
            aria-pressed={language === code}
            onClick={() => setLanguage(code)}
            className="relative min-w-11 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-muted transition-colors hover:text-text aria-pressed:text-text"
          >
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{name}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn-icon" onClick={flipTheme} aria-label={t.common.switchTheme} title={t.common.switchTheme}>
        {/* Both icons are rendered; CSS shows the one for the active theme. */}
        <Sun aria-hidden className="logo-dark size-5" />
        <Moon aria-hidden className="logo-light size-5" />
      </button>
    </div>
  );
}
