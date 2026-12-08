"use client";

import { ChevronLeft, Menu } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { SettingsNav } from "@/components/settings/settings-nav";
import { useLanguage } from "@/lib/i18n";
import { openDialog, closeDialog, d, gsap, onDialogCancel } from "@/lib/motion";
import type { NavItem } from "@/lib/navigation";
import { NavLinks } from "./app-shell";

/**
 * Phone menu: a sheet from the bottom, so every link is near the thumb (owner's Version 2, 5 Dec).
 * Same rows and icons as the computer menu. Studio settings opens its sections inside the same sheet.
 * When rows do not fit, the last one stays half visible under a soft fade, so it is clear there is more.
 * Closes with a tap on the dim area, a swipe down on the handle, or the phone's back button.
 */
export function PhoneMenu({ items, pathname }: { items: NavItem[]; pathname: string }) {
  const { t } = useLanguage();
  const sheet = useRef<HTMLDialogElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);
  const settingsPanel = useRef<HTMLDivElement>(null);
  const [level, setLevel] = useState<0 | 1>(0);
  const [opened, setOpened] = useState(0);
  const [height, setHeight] = useState<number | null>(null);
  const [more, setMore] = useState([false, false]);
  const settings = items.find((item) => item.list === "settings");
  const inSettings = Boolean(settings?.href && (pathname === settings.href || pathname.startsWith(`${settings.href}/`)));

  // Which level still has rows below the fold (the fade shows only then).
  const overflowing = () =>
    [menuPanel.current, settingsPanel.current].map((el) => Boolean(el && el.scrollHeight - el.scrollTop - el.clientHeight > 2));

  function open() {
    // Inside Studio settings the sheet opens on its sections; one tap back shows the full menu.
    setLevel(inSettings ? 1 : 0);
    openDialog(sheet.current);
    setOpened((n) => n + 1);
  }
  const close = () => closeDialog(sheet.current);

  // The sheet is as tall as the level shown (up to its limit); it grows or shrinks when the level changes.
  useEffect(() => {
    if (!opened) return;
    const measure = () => {
      setHeight((level ? settingsPanel : menuPanel).current?.offsetHeight ?? null);
      setMore(overflowing());
    };
    measure();
    // The page you are on is always in sight, even when it sits below the fold (fade stays clear of it).
    const panel = (level ? settingsPanel : menuPanel).current;
    const here = panel?.querySelector<HTMLElement>('[aria-current="page"]');
    if (panel && here) {
      const below = here.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom + 40;
      if (below > 0) panel.scrollTop += below;
    }
    const observer = new ResizeObserver(measure);
    [menuPanel.current, settingsPanel.current].forEach((el) => el && observer.observe(el));
    // A phone turned sideways past the phone width gets the computer menu instead.
    const wide = window.matchMedia("(min-width: 48rem)");
    const leave = () => wide.matches && sheet.current?.close();
    wide.addEventListener("change", leave);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", leave);
    };
  }, [level, opened]);

  // Swipe down on the handle (or the level title) to close; a short pull springs back.
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const onDown = (event: PointerEvent) => {
    drag.current = { y: event.clientY, t: performance.now(), dy: 0 };
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, event.clientY - drag.current.y);
    gsap.set(sheet.current, { y: drag.current.dy });
  };
  const onUp = () => {
    const pull = drag.current;
    drag.current = null;
    if (!pull) return;
    const speed = pull.dy / Math.max(1, performance.now() - pull.t);
    if (pull.dy > 80 || (pull.dy > 16 && speed > 0.5)) close();
    else gsap.to(sheet.current, { y: 0, duration: d(0.2), ease: "power2.out" });
  };
  const handle = { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp };

  const fade = (i: number) => (
    <div
      aria-hidden
      className={`menu-fade pointer-events-none sticky bottom-0 -mt-10 h-10 flex-none transition-opacity duration-200 ${more[i] ? "" : "opacity-0"}`}
    />
  );
  const onScroll = () => setMore(overflowing());

  return (
    <>
      <button type="button" className="btn-icon md:!hidden" onClick={open} aria-label={t.common.openMenu}>
        <Menu aria-hidden className="size-5" />
      </button>
      <dialog tabIndex={-1}
        ref={sheet}
        className="menu-sheet sidebar md:hidden"
        aria-label={t.nav.label}
        onCancel={onDialogCancel}
        onClose={() => setHeight(null)}
        onClick={(event) => event.target === sheet.current && close()}
      >
        <div aria-hidden className="flex h-6 cursor-grab touch-none items-center justify-center" {...handle}>
          <span className="h-[5px] w-10 rounded-full bg-line" />
        </div>
        <div className="overflow-hidden transition-[height] duration-[280ms] ease-out" style={height == null ? undefined : { height }}>
          <div
            className="flex items-start transition-transform duration-[280ms] ease-[cubic-bezier(0.32,0.72,0,1)]"
            style={{ transform: `translateX(${level * -100}%)` }}
          >
            <div ref={menuPanel} inert={level !== 0} onScroll={onScroll} className="menu-panel flex w-full flex-none flex-col gap-1 overflow-y-auto px-3 pb-3">
              <nav aria-label={t.nav.label} className="flex flex-col gap-1">
                <NavLinks items={items} pathname={pathname} onNavigate={close} onOpenSettings={() => setLevel(1)} />
              </nav>
              {fade(0)}
            </div>
            <div ref={settingsPanel} inert={level !== 1} onScroll={onScroll} className="menu-panel flex w-full flex-none flex-col overflow-y-auto pb-3">
              {settings ? (
                <>
                  {/* Plain back row (no box), the whole row is the target. Stays on top while the list scrolls; it also drags the sheet down. */}
                  <div className="sticky top-0 z-10 flex-none bg-[var(--side-raised)] px-3">
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-center gap-2 border-b border-line pb-1 text-left font-display text-base font-semibold"
                      aria-label={`${t.common.backToMenu}: ${t.nav[settings.key]}`}
                      onClick={() => setLevel(0)}
                      {...handle}
                    >
                      <ChevronLeft aria-hidden className="size-5 text-muted" />
                      {t.nav[settings.key]}
                    </button>
                  </div>
                  <SettingsNav onNavigate={close} className="flex flex-none flex-col gap-1 px-3 pt-2" />
                </>
              ) : null}
              {fade(1)}
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
