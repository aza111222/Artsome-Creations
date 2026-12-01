"use client";

import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useLanguage } from "@/lib/i18n";
import type { Role } from "@/lib/roles";
import { switchRole } from "@/lib/switch-role";

/** Header menu for people with more than one role. Escape and outside clicks close it. */
export function RoleSwitcher() {
  const { t } = useLanguage();
  const { role, roles } = useCurrentUser();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (roles.length < 2) return null;

  async function choose(next: Role) {
    if (next === role || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await switchRole(next);
      // A full page load drops everything loaded under the old role.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dashboard");
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        popoverTarget="role-menu"
        className="flex min-h-11 items-center gap-2 rounded-[10px] border border-line bg-card px-3.5 font-semibold disabled:opacity-60"
        disabled={busy}
        aria-label={`${t.roleSwitch.label}: ${t.roles[role]}`}
      >
        {busy ? t.login.working : t.roles[role]}
        <ChevronDown aria-hidden className="size-4" />
      </button>
      <div id="role-menu" popover="auto" className="role-menu">
        <p className="px-3 py-2 text-sm text-muted">{t.roleSwitch.label}</p>
        {roles.map((item) => (
          <button
            key={item}
            type="button"
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 text-left font-semibold hover:bg-soft aria-pressed:bg-soft aria-pressed:text-accent"
            aria-pressed={item === role}
            disabled={busy}
            onClick={() => choose(item)}
          >
            {t.roles[item]}
            {item === role ? <Check aria-hidden className="size-4" /> : null}
          </button>
        ))}
        {failed ? <p role="alert" className="px-3 py-2 text-accent">{t.roleSwitch.failed}</p> : null}
      </div>
    </>
  );
}
