import { CalendarDays, Clapperboard, House, MessageSquare, Wallet, type LucideIcon } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/en";

export type NavItem = {
  key: Exclude<keyof Dictionary["nav"], "label" | "signOut">;
  icon: LucideIcon;
  /** Missing href means the page is not built yet. */
  href?: string;
  /** Which searchable second sidebar the page uses. Pages without one get the full sidebar. */
  list?: "projects" | "messages";
};

/** One entry per role. Other roles are added together with their pages. */
export const navigation = {
  client: [
    { key: "dashboard", icon: House, href: "/dashboard" },
    { key: "projects", icon: Clapperboard, href: "/projects", list: "projects" },
    { key: "messages", icon: MessageSquare, href: "/messages", list: "messages" },
    { key: "payments", icon: Wallet },
    { key: "calendar", icon: CalendarDays },
  ],
} satisfies Record<string, NavItem[]>;

export type Role = keyof typeof navigation;
