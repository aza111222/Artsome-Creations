import { CalendarDays, Clapperboard, House, Inbox, MessageSquare, Settings, Users, Wallet, type LucideIcon } from "lucide-react";
import type { Dictionary } from "@/lib/i18n/en";
import type { Role } from "@/lib/roles";

export type NavItem = {
  key: Exclude<keyof Dictionary["nav"], "label" | "signOut" | "profile">;
  icon: LucideIcon;
  /** Missing href means the page is not built yet. */
  href?: string;
  /** Which searchable second sidebar the page uses. Pages without one get the full sidebar. */
  list?: "projects" | "messages" | "settings";
  /** Pages below this one (like /leads/123) keep this item lit. */
  nested?: boolean;
};

const dashboard: NavItem = { key: "dashboard", icon: House, href: "/dashboard" };
const leads: NavItem = { key: "leads", icon: Inbox, href: "/leads", nested: true };
const userAdmin: NavItem[] = [dashboard, { key: "users", icon: Users, href: "/users" }];
const payments: NavItem = { key: "payments", icon: Wallet, href: "/payments" };

/** Menu for each role. Pages are added to a role as they are built. */
export const navigation: Record<Role, NavItem[]> = {
  client: [
    dashboard,
    { key: "projects", icon: Clapperboard, href: "/projects", list: "projects" },
    { key: "messages", icon: MessageSquare, href: "/messages", list: "messages", nested: true },
    { key: "payments", icon: Wallet },
    { key: "calendar", icon: CalendarDays },
  ],
  salesperson: [dashboard, leads],
  sales_lead: [dashboard, leads],
  pm: [dashboard, { key: "projects", icon: Clapperboard, href: "/projects", nested: false }],
  artist: [dashboard],
  accountant: [dashboard, payments],
  hr: [dashboard],
  admin: userAdmin,
  owner: [...userAdmin, payments, { key: "settings", icon: Settings, href: "/settings", list: "settings", nested: true }],
};
