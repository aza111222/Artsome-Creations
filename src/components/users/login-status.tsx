"use client";

import { useLanguage } from "@/lib/i18n";
import type { UserRow } from "@/lib/users";

// A fixed time zone, so the server and the browser print the same day.
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Karachi" });

/** A coloured dot and one line: signed in (with the last time), or still waiting for the invite. */
export function LoginStatus({ user }: { user: UserRow }) {
  const { t } = useLanguage();
  const u = t.users;
  const done = Boolean(user.last_sign_in_at);
  return (
    <span className="flex flex-col">
      <span className="flex items-center gap-2 text-sm font-bold">
        <span aria-hidden className={`size-2.5 rounded-full ${done ? "bg-[#12c07f]" : "bg-[#f97316]"}`} />
        {done ? u.loggedIn : u.invitePending}
      </span>
      <span className="pl-[18px] text-xs text-muted">
        {done ? day(user.last_sign_in_at as string) : `${u.invitedOn} ${day(user.created_at)}`}
      </span>
    </span>
  );
}
