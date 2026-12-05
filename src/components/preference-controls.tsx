"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n";
import { PREFERENCE_KEYS, writePreference } from "@/lib/preferences";
import { gsap, reduced } from "@/lib/motion";
import { toggleTheme, type Theme } from "@/lib/theme";

function applyTheme() {
  const device: Theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const saved = document.documentElement.dataset.theme as Theme | undefined;
  const { next, stored } = toggleTheme(saved ?? device, device);
  if (stored) document.documentElement.dataset.theme = next;
  else delete document.documentElement.dataset.theme;
  writePreference(PREFERENCE_KEYS.theme, stored);
}

/** Moon sets to the right, sun rises from the left (or the other way): both turn round a point under the button. */
function swapIcons(button: HTMLButtonElement, wasDark: boolean) {
  const sun = button.querySelector<SVGElement>(".logo-dark");
  const moon = button.querySelector<SVGElement>(".logo-light");
  if (!sun || !moon) return;
  const leaving = wasDark ? sun : moon;
  const coming = wasDark ? moon : sun;
  gsap.killTweensOf([sun, moon]);
  gsap.set(leaving, { display: "block", transformOrigin: "50% 260%" });
  gsap.fromTo(leaving, { rotation: 0, opacity: 1 }, {
    rotation: 75, opacity: 0, duration: 0.4, ease: "sine.in",
    onComplete: () => gsap.set(leaving, { clearProps: "all" }),
  });
  gsap.fromTo(coming, { rotation: -75, opacity: 0, transformOrigin: "50% 260%" }, {
    rotation: 0, opacity: 1, duration: 0.5, delay: 0.08, ease: "back.out(1.4)",
    clearProps: "transform,opacity,transformOrigin",
  });
}

let switching = false;

/** The page cross-fades to the new theme (where the browser can do it); the icon swap runs inside it. */
function flipTheme(button: HTMLButtonElement) {
  if (switching) return;
  const wasDark = getComputedStyle(button.querySelector(".logo-dark") ?? button).display !== "none";
  const doc = document as Document & { startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  if (reduced() || !doc.startViewTransition) {
    applyTheme();
    if (!reduced()) swapIcons(button, wasDark);
    return;
  }
  const root = document.documentElement;
  root.classList.add("theme-wave");
  switching = true;
  const change = doc.startViewTransition(() => {
    applyTheme();
    swapIcons(button, wasDark);
  });
  change.finished
    .catch(() => {})
    .finally(() => {
      switching = false;
      root.classList.remove("theme-wave");
    });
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
      <button type="button" className="theme-icon btn-icon relative overflow-hidden" onClick={(event) => flipTheme(event.currentTarget)} aria-label={t.common.switchTheme} title={t.common.switchTheme}>
        {/* Both icons are rendered; CSS shows the one for the active theme. */}
        <span className="grid size-5 *:[grid-area:1/1]">
          <Sun aria-hidden className="logo-dark size-5" />
          <Moon aria-hidden className="logo-light size-5" />
        </span>
      </button>
    </div>
  );
}
