"use client";

import { Check } from "lucide-react";
import { Fragment } from "react";
import { useLanguage } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { ROLES, type Role } from "@/lib/roles";

type Action = Exclude<keyof Dictionary["access"], "note" | "action" | "yes" | "no" | `group${string}`>;

/** A summary of docs/role-permissions.md for reading. The database enforces the real rules. */
const GROUPS: { title: "groupUsers" | "groupProjects" | "groupMoney"; rows: [Action, Role[]][] }[] = [
  {
    title: "groupUsers",
    rows: [
      ["manageUsers", ["admin", "owner"]],
      ["changeOwner", ["owner"]],
      ["settings", ["admin", "owner"]],
    ],
  },
  {
    title: "groupProjects",
    rows: [
      ["brief", ["client"]],
      ["leads", ["salesperson"]],
      ["quote", ["sales_lead"]],
      ["assign", ["pm"]],
      ["tasks", ["artist"]],
    ],
  },
  {
    title: "groupMoney",
    rows: [
      ["proof", ["client"]],
      ["payments", ["accountant"]],
      ["refunds", ["owner"]],
      ["leave", ["hr"]],
    ],
  },
];

export function AccessTable() {
  const { t } = useLanguage();
  const a = t.access;

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-prose text-muted">{a.note}</p>
      <div className="overflow-x-auto rounded-[14px] border border-line bg-card" tabIndex={0} role="region" aria-label={t.users.tabAccess}>
        <table className="w-full min-w-[900px] border-collapse">
          <thead>
            <tr className="text-sm text-muted">
              <th scope="col" className="sticky left-0 bg-card px-4 py-3 text-left">{a.action}</th>
              {ROLES.map((role) => (
                <th scope="col" key={role} className="w-[76px] px-1 py-3">{t.roles[role]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((group) => (
              <Fragment key={group.title}>
                <tr className="border-t border-line bg-bg">
                  <th scope="colgroup" colSpan={ROLES.length + 1} className="px-4 py-2.5 text-left text-sm">{a[group.title]}</th>
                </tr>
                {group.rows.map(([action, allowed]) => (
                  <tr key={action} className="border-t border-line">
                    <th scope="row" className="sticky left-0 bg-card px-4 py-3 text-left font-normal">{a[action]}</th>
                    {ROLES.map((role) => (
                      <td key={role} className="text-center">
                        {allowed.includes(role) ? (
                          <>
                            <Check aria-hidden className="inline size-5 text-accent" />
                            <span className="sr-only">{a.yes}</span>
                          </>
                        ) : (
                          <>
                            <span aria-hidden className="text-muted">–</span>
                            <span className="sr-only">{a.no}</span>
                          </>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
