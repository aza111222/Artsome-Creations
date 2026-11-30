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

export function PreferenceControls() {
  const { language, t, setLanguage } = useLanguage();
  const short = language === "en" ? "EN" : "UR";

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <div className="flex items-center gap-2">
      {/* Shows the active language; one press switches to the other. */}
      <button
        type="button"
        className="btn-icon text-sm font-bold"
        onClick={() => setLanguage(language === "en" ? "ur-Latn" : "en")}
        // Starts with the visible letters so voice control can find the button.
        aria-label={`${short}: ${t.common.switchLanguage}`}
        title={t.common.switchLanguage}
      >
        {short}
      </button>
      <button type="button" className="btn-icon" onClick={flipTheme} aria-label={t.common.switchTheme} title={t.common.switchTheme}>
        {/* Both icons are rendered; CSS shows the one for the active theme. */}
        <Sun aria-hidden className="logo-dark size-5" />
        <Moon aria-hidden className="logo-light size-5" />
      </button>
    </div>
  );
}
