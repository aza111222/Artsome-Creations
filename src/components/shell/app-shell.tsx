"use client";

import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { BearMark } from "@/components/logo";
import { PreferenceControls } from "@/components/preference-controls";
import { useLanguage } from "@/lib/i18n";
import { navigation, type NavItem, type Role } from "@/lib/navigation";
import { PREFERENCE_KEYS, usePreference, writePreference } from "@/lib/preferences";
import { ListPane } from "./list-pane";

/**
 * Shared frame for every role.
 * Dashboard: full sidebar. List pages: icon rail plus a searchable second sidebar.
 * Small screens: a drawer for navigation and one panel at a time.
 */
export function AppShell({ role, children }: { role: Role; children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const drawer = useRef<HTMLDialogElement>(null);
  const listHidden = usePreference(PREFERENCE_KEYS.listHidden) === "yes";

  const items: NavItem[] = navigation[role];
  const current = items.find((item) => item.href === pathname);
  const list = current?.list;
  const closeDrawer = () => drawer.current?.close();

  // An open drawer would keep the page blocked after the window grows past mobile size.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 48rem)");
    const close = () => wide.matches && drawer.current?.close();
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);

  return (
    <div className="flex h-dvh">
      <a href="#content" className="btn sr-only focus:not-sr-only focus:!absolute focus:!px-4 focus:top-2 focus:left-2 focus:z-30">
        {t.common.skipToContent}
      </a>

      {list ? (
        <nav aria-label={t.nav.label} className="sidebar hidden w-[68px] flex-none flex-col items-center gap-2 border-r border-line py-3.5 md:flex">
          <div className="mb-3">
            <BearMark />
          </div>
          <NavLinks items={items} pathname={pathname} compact />
        </nav>
      ) : (
        <nav aria-label={t.nav.label} className="sidebar hidden w-58 flex-none flex-col gap-1 overflow-y-auto border-r border-line px-3.5 py-5 md:flex">
          <div className="px-1.5 pb-4">
            <BearMark />
          </div>
          <NavLinks items={items} pathname={pathname} />
        </nav>
      )}

      <dialog ref={drawer} className="drawer sidebar md:hidden" aria-label={t.nav.label} onClick={(event) => event.target === drawer.current && closeDrawer()}>
        <div className="flex items-center justify-between gap-3 pb-5">
          <BearMark />
          <button type="button" className="btn-ghost !px-0" onClick={closeDrawer} aria-label={t.common.closeMenu}>
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <nav aria-label={t.nav.label} className="flex flex-1 flex-col gap-1">
          <NavLinks items={items} pathname={pathname} onNavigate={closeDrawer} />
        </nav>
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 md:px-6">
          <button type="button" className="btn-ghost !px-0 md:hidden" onClick={() => drawer.current?.showModal()} aria-label={t.common.openMenu}>
            <Menu aria-hidden className="size-5" />
          </button>
          {list ? (
            <button
              type="button"
              className="btn-ghost !hidden !px-0 md:!inline-flex"
              onClick={() => writePreference(PREFERENCE_KEYS.listHidden, listHidden ? null : "yes")}
              aria-expanded={!listHidden}
              aria-label={listHidden ? t.lists.show : t.lists.hide}
              title={listHidden ? t.lists.show : t.lists.hide}
            >
              {listHidden ? <PanelLeftOpen aria-hidden className="size-5" /> : <PanelLeftClose aria-hidden className="size-5" />}
            </button>
          ) : null}
          <h1 className="mr-auto text-xl">{current ? t.nav[current.key] : t.brand}</h1>
          <PreferenceControls />
        </header>

        <div className="flex min-h-0 flex-1">
          {list ? (
            <div
              className={`w-full overflow-hidden transition-[width,visibility] duration-[220ms] md:flex-none md:border-line ${
                listHidden ? "md:invisible md:w-0" : "md:w-[300px] md:border-r"
              }`}
            >
              <ListPane key={list} kind={list} />
            </div>
          ) : null}
          <main id="content" tabIndex={-1} className={`min-w-0 flex-1 overflow-y-auto p-4 md:p-8 ${list ? "hidden md:block" : ""}`}>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

type NavLinksProps = { items: NavItem[]; pathname: string; compact?: boolean; onNavigate?: () => void };

function NavLinks({ items, pathname, compact, onNavigate }: NavLinksProps) {
  const { t } = useLanguage();
  const shape = compact ? "nav-item w-11 justify-center !px-0" : "nav-item";
  const text = (label: string) => (compact ? <span className="tip">{label}</span> : <span>{label}</span>);

  return (
    <>
      {items.map(({ key, href, icon: Icon }) => {
        const label = t.nav[key];
        if (!href) {
          const soon = `${label}: ${t.common.comingLater}`;
          return (
            <span key={key} className={`${shape} opacity-55`}>
              <Icon aria-hidden className="size-5 flex-none" />
              {compact ? <span className="tip">{soon}</span> : <span>{label}</span>}
              <span className="sr-only">{compact ? soon : t.common.comingLater}</span>
            </span>
          );
        }
        return (
          <Link
            key={key}
            href={href}
            className={shape}
            aria-current={pathname === href ? "page" : undefined}
            aria-label={compact ? label : undefined}
            onClick={onNavigate}
          >
            <Icon aria-hidden className="size-5 flex-none" />
            {text(label)}
          </Link>
        );
      })}
      <Link href="/login" className={`${shape} mt-auto`} aria-label={compact ? t.nav.signOut : undefined} onClick={onNavigate}>
        <LogOut aria-hidden className="size-5 flex-none" />
        {text(t.nav.signOut)}
      </Link>
    </>
  );
}
