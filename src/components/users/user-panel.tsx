"use client";

import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useLanguage } from "@/lib/i18n";
import { DetailsForm } from "@/components/profile/details-form";
import type { Details } from "@/lib/profile";
import { ROLES, type Role } from "@/lib/roles";
import type { UserRow } from "@/lib/users";

type Props = {
  user: UserRow;
  details: Details;
  busy: boolean;
  onClose: () => void;
  onSave: (roles: Role[]) => void;
  onReset: () => void;
  onDetailsDone: (error: "nameRequired" | "phoneInvalid" | "notAllowed" | "unknown" | null) => void;
};

/** One person's controls. More sections (details, projects, tasks, chat) join as those parts are built. */
export function UserPanel({ user, details, busy, onClose, onSave, onReset, onDetailsDone }: Props) {
  const { t } = useLanguage();
  const me = useCurrentUser();
  const [editing, setEditing] = useState(false);
  const [chosen, setChosen] = useState<Role[]>(user.roles);
  const u = t.users;
  const changed = chosen.length !== user.roles.length || chosen.some((role) => !user.roles.includes(role));

  function save(event: FormEvent) {
    event.preventDefault();
    onSave(chosen);
  }

  return (
    <aside aria-labelledby="user-panel-name" className="enter flex flex-col gap-5 rounded-[14px] border border-line bg-card p-5 xl:w-[340px] xl:flex-none">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 break-words">
          <h3 id="user-panel-name" tabIndex={-1} className="text-2xl">{user.display_name}</h3>
          <p className="text-muted">{user.email}</p>
          {/* A fixed time zone, so the server and the browser print the same day. */}
          <p className="text-sm text-muted">
            {u.joined} {new Date(user.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" })}
          </p>
        </div>
        <button type="button" className="btn-icon flex-none" onClick={onClose} aria-label={t.common.close}>
          <X aria-hidden className="size-5" />
        </button>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h4 className="font-bold">{u.details}</h4>
          {editing ? null : (
            <button type="button" className="btn-icon !w-auto px-2 text-sm font-bold text-accent" onClick={() => setEditing(true)} disabled={busy}>{t.profile.edit}</button>
          )}
        </div>
        {editing ? (
          <DetailsForm
            userId={user.id}
            name={user.display_name}
            details={details}
            group="all"
            onCancel={() => setEditing(false)}
            onDone={(error) => {
              if (!error) setEditing(false);
              onDetailsDone(error);
            }}
          />
        ) : (
          <dl className="flex flex-col gap-2 text-sm">
            {([["phone", details.phone], ["address", details.address], ["city", details.city], ["country", details.country]] as const).map(([key, value]) => (
              <div key={key} className="grid grid-cols-[72px_1fr] gap-2">
                <dt className="text-muted">{t.profile[key]}</dt>
                <dd className={`break-words ${value ? "" : "text-muted"}`}>{value ?? t.profile.notAdded}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <form className="flex flex-col gap-3 border-t border-line pt-4" onSubmit={save}>
        <fieldset className="grid grid-cols-2 gap-x-3">
          <legend className="mb-1 font-bold">{u.roles}</legend>
          {ROLES.map((role) => (
            <label key={role} className="flex min-h-11 items-center gap-2.5 has-disabled:opacity-55">
              <input
                type="checkbox"
                className="size-[18px] flex-none accent-btn"
                checked={chosen.includes(role)}
                // Only an Owner may give or remove the Owner role.
                disabled={busy || (role === "owner" && me.role !== "owner")}
                onChange={(event) =>
                  setChosen((now) => (event.target.checked ? [...now, role] : now.filter((item) => item !== role)))
                }
              />
              {t.roles[role]}
            </label>
          ))}
        </fieldset>
        <button type="submit" className="btn btn-compact disabled:opacity-50" disabled={busy || !changed}>{u.save}</button>
      </form>

      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <h4 className="font-bold">{u.password}</h4>
        <p className="text-sm text-muted">{u.resetHint}</p>
        <button type="button" className="btn-ghost disabled:opacity-50" onClick={onReset} disabled={busy || user.status !== "active"}>
          {u.resetSend}
        </button>
      </div>
    </aside>
  );
}
