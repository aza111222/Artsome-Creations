"use client";

import { ChevronRight, LogOut, PanelLeftClose, PanelLeftOpen, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BearMark } from "@/components/logo";
import { PreferenceControls } from "@/components/preference-controls";
import { useLanguage } from "@/lib/i18n";
import { navigation, type NavItem } from "@/lib/navigation";
import type { Role } from "@/lib/roles";
import { PREFERENCE_KEYS, usePreference, writePreference } from "@/lib/preferences";
import { signOut } from "@/lib/sign-out";
import { ListPane } from "./list-pane";
import { PhoneMenu } from "./phone-menu";
import { RoleSwitcher } from "./role-switcher";
import { ShellLayoutContext } from "./shell-layout";

/**
 * Shared frame for every role.
 * Dashboard: full sidebar that can be collapsed. List pages: icon rail plus a searchable second sidebar.
 * Small screens: a menu sheet from the bottom and one panel at a time.
 */
export function AppShell({ role, children }: { role: Role; children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const listHidden = usePreference(PREFERENCE_KEYS.listHidden) === "yes";

  const items: NavItem[] = navigation[role];
  const current =
    items.find((item) => item.href === pathname) ?? items.find((item) => item.nested && item.href && pathname.startsWith(`${item.href}/`));
  // On a phone, a page inside a list (one chat) shows the page, not the list.
  const detail = Boolean(current?.list) && pathname !== current?.href;
  const list = current?.list;
  const collapsed = usePreference(PREFERENCE_KEYS.sidebarCollapsed) === "yes";
  const [panelOpen, setPanelOpen] = useState(false);
  const compact = Boolean(list) || collapsed || panelOpen;
  // A page with a second sidebar folds the menu to icons, and it stays folded after you leave:
  // the menu only changes when you press the toggle, never jumps back open by itself (owner, 5 Dec).
  useEffect(() => {
    if (list && !collapsed) writePreference(PREFERENCE_KEYS.sidebarCollapsed, "yes");
  }, [list, collapsed]);
  // The second sidebar stays in the page (width 0) on other pages, so it slides in and out with the menu
  // instead of popping in. Its last rows stay visible while it closes.
  // Going to another page changes the menu and the second sidebar at once, under the new page's fade:
  // sliding them would push the page sideways twice (menu folds, then the list opens). Only the toggle
  // (same page) animates them (owner, 5 Dec).
  const [instant, setInstant] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setInstant(true);
  }
  useEffect(() => {
    if (!instant) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false)));
    return () => cancelAnimationFrame(id);
  }, [instant]);
  const [lastList, setLastList] = useState(list);
  if (list && list !== lastList) setLastList(list);
  const shownList = list ?? lastList;
  const toggleKey = list ? PREFERENCE_KEYS.listHidden : PREFERENCE_KEYS.sidebarCollapsed;
  const toggleClosed = list ? listHidden : collapsed;
  const toggleLabel = list
    ? listHidden ? t.lists.show : t.lists.hide
    : collapsed ? t.common.expandSidebar : t.common.collapseSidebar;
  return (
    <div className="fixed inset-0 flex overflow-hidden" data-instant={instant || undefined}>
      <a href="#content" className="btn sr-only focus:not-sr-only focus:!absolute focus:!px-4 focus:top-2 focus:left-2 focus:z-30">
        {t.common.skipToContent}
      </a>

      {/* Both widths share padding, gaps and logo height, so icons never move. Only the width and labels change. */}
      <nav
        aria-label={t.nav.label}
        className={`sidebar hidden flex-none flex-col gap-1 border-r px-3 py-4 transition-[width] duration-[220ms] md:flex ${
          compact ? "w-[69px]" : "w-58"
        }`}
      >
        <div className="mb-3 flex h-11 flex-none items-center pl-0.5">
          <BearMark />
        </div>
        <NavLinks items={items} pathname={pathname} compact={compact} />
      </nav>


      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar, menu and second sidebar share the light menu colour (one frame); only the work area is cream.
            The menu line runs full height; this line stops at the menu, never under the logo. */}
        <header className="sidebar flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 md:px-6">
          <PhoneMenu items={items} pathname={pathname} />
          {/* One toggle in one place: the second sidebar on list pages, the main sidebar elsewhere. */}
          <button
            type="button"
            className="btn-icon !hidden md:!inline-flex"
            onClick={() => writePreference(toggleKey, toggleClosed ? null : "yes")}
            aria-expanded={!toggleClosed}
            aria-label={toggleLabel}
            title={toggleLabel}
          >
            {toggleClosed ? <PanelLeftOpen aria-hidden className="size-5" /> : <PanelLeftClose aria-hidden className="size-5" />}
          </button>
          <h1 className="mr-auto text-xl">{current ? t.nav[current.key] : pathname === "/profile" ? t.nav.profile : pathname === "/projects/new" ? t.brief.title : t.brand}</h1>
          <RoleSwitcher />
          <PreferenceControls />
        </header>

        <div className="flex min-h-0 flex-1">
          <div
            aria-hidden={!list || undefined}
            inert={!list}
            className={`shell-list sidebar overflow-hidden transition-[width,visibility] duration-[220ms] md:flex-none md:border-line ${
              list ? `w-full ${detail ? "max-md:hidden " : ""}` : "max-md:hidden "
            }${!list || listHidden ? "md:invisible md:w-0" : "md:w-[300px] md:border-r"}`}
          >
            {/* Fixed width inside, so the rows do not squeeze while the bar opens or closes. */}
            <div className={`h-full w-full transition-transform duration-[220ms] ease-out md:w-[300px] ${!list || listHidden ? "md:-translate-x-full" : ""}`}>
              {shownList ? <ListPane key={shownList} kind={shownList} /> : null}
            </div>
          </div>
          <main id="content" tabIndex={-1} className={`min-w-0 flex-1 overflow-y-auto p-4 md:p-8 ${list && !detail ? "hidden md:block" : ""}`}>
            {/* A new key per page replays the short fade, so page changes do not snap.
                Settings sections share one key: unsaved rates must survive a look at another section. */}
            <ShellLayoutContext value={setPanelOpen}>
              <div key={pathname.startsWith("/settings/") ? "/settings" : pathname} className="enter h-full">
                {children}
              </div>
            </ShellLayoutContext>
          </main>
        </div>
      </div>
    </div>
  );
}

type NavLinksProps = {
  items: NavItem[];
  pathname: string;
  compact?: boolean;
  onNavigate?: () => void;
  /** Phone menu: Studio settings opens its sections inside the sheet instead of leaving. */
  onOpenSettings?: () => void;
};

export function NavLinks({ items, pathname, compact, onNavigate, onOpenSettings }: NavLinksProps) {
  const { t } = useLanguage();
  // The label stays in the page when compact (screen readers still read it); it only fades and clips.
  const text = (label: string) => (
    <>
      <span className={`min-w-0 overflow-hidden whitespace-nowrap transition-opacity duration-[220ms] ${compact ? "opacity-0" : ""}`}>{label}</span>
      {compact ? <span aria-hidden className="tip">{label}</span> : null}
    </>
  );

  return (
    <>
      {items.map(({ key, href, icon: Icon, nested, list }) => {
        const label = t.nav[key];
        const lit = pathname === href || (nested && href && pathname.startsWith(`${href}/`));
        if (onOpenSettings && list === "settings") {
          return (
            <button key={key} type="button" className="nav-item flex-none text-left" aria-current={lit ? "page" : undefined} onClick={onOpenSettings}>
              <Icon aria-hidden className="size-5 flex-none" />
              {text(label)}
              <ChevronRight aria-hidden className="ml-auto size-5 flex-none" />
            </button>
          );
        }
        if (!href) {
          return (
            <span key={key} className="nav-item flex-none opacity-55">
              <Icon aria-hidden className="size-5 flex-none" />
              {text(label)}
              <span className="sr-only">{t.common.comingLater}</span>
            </span>
          );
        }
        return (
          <Link
            key={key}
            href={href}
            className="nav-item flex-none"
            aria-current={lit ? "page" : undefined}
            onClick={onNavigate}
          >
            <Icon aria-hidden className="size-5 flex-none" />
            {text(label)}
          </Link>
        );
      })}
      <Link
        href="/profile"
        className="nav-item mt-auto flex-none"
        aria-current={pathname === "/profile" ? "page" : undefined}
        onClick={onNavigate}
      >
        <UserRound aria-hidden className="size-5 flex-none" />
        {text(t.nav.profile)}
      </Link>
      <button
        type="button"
        className="nav-item flex-none text-left"
        onClick={() => {
          onNavigate?.();
          void signOut();
        }}
      >
        <LogOut aria-hidden className="size-5 flex-none" />
        {text(t.nav.signOut)}
      </button>
    </>
  );
}
