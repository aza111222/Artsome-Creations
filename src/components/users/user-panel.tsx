"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useCurrentUser } from "@/components/current-user";
import { useLanguage } from "@/lib/i18n";
import { openDialog, closeDialog, Collapse, onDialogCancel } from "@/lib/motion";
import { DetailsForm } from "@/components/profile/details-form";
import type { Details } from "@/lib/profile";
import { ROLES, type Role } from "@/lib/roles";
import type { UserRow } from "@/lib/users";
import { LoginStatus } from "./login-status";

type Props = {
  user: UserRow;
  details: Details;
  busy: boolean;
  onClose: () => void;
  onSave: (roles: Role[]) => void;
  onReset: () => void;
  onDetailsDone: (
    error: "nameRequired" | "phoneInvalid" | "notAllowed" | "unknown" | null,
  ) => void;
  /** A problem from the last save, shown inside the panel (the page behind is covered). */
  error?: string | null;
};

/** One person's controls. More sections (details, projects, tasks, chat) join as those parts are built. */
/** Opens as a side sheet from the right, like the service panel in Studio settings. */
export function UserPanel({
  user,
  details,
  busy,
  onClose,
  onSave,
  onReset,
  onDetailsDone,
  error = null,
}: Props) {
  const sheet = useRef<HTMLDialogElement>(null);
  /** Supabase allows one email a minute per person. */
  const [cooling, setCooling] = useState(false);
  const invite = !user.last_sign_in_at;
  useEffect(() => {
    const dialog = sheet.current;
    openDialog(dialog);
  }, []);
  const { t } = useLanguage();
  const me = useCurrentUser();
  const [editing, setEditing] = useState(false);
  const [chosen, setChosen] = useState<Role[]>(user.roles);
  const u = t.users;
  const changed =
    chosen.length !== user.roles.length ||
    chosen.some((role) => !user.roles.includes(role));

  function save(event: FormEvent) {
    event.preventDefault();
    onSave(chosen);
  }

  return (
    <dialog tabIndex={-1}
      ref={sheet}
      className="sheet"
      aria-labelledby="user-panel-name"
      onCancel={onDialogCancel}
      onClose={onClose}
      onClick={(event) =>
        event.target === sheet.current && closeDialog(sheet.current)
      }
    >
      <div className="flex min-h-full flex-col gap-5 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 break-words">
            <h2 id="user-panel-name" tabIndex={-1} className="text-2xl">
              {user.display_name}
            </h2>
            <p className="text-muted">{user.email}</p>
            {/* A fixed time zone, so the server and the browser print the same day. */}
            <p className="text-sm text-muted">
              {u.joined}{" "}
              {new Date(user.created_at).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "Asia/Karachi",
              })}
            </p>
            <LoginStatus user={user} />
          </div>
          <button
            type="button"
            className="btn-icon flex-none"
            onClick={() => closeDialog(sheet.current)}
            aria-label={t.common.close}
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <Collapse show={error !== null} gap={20}>
          <p role="alert" className="rounded-[10px] bg-soft p-3.5">
            {error}
          </p>
        </Collapse>

        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <div className="flex min-h-11 items-center justify-between gap-2">
            <h4 className="font-bold">{u.details}</h4>
            {editing ? null : (
              <button
                type="button"
                className="btn-icon !w-auto px-2 text-sm font-bold text-accent"
                onClick={() => setEditing(true)}
                disabled={busy}
              >
                {t.profile.edit}
              </button>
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
              {(
                [
                  ["phone", details.phone],
                  ["address", details.address],
                  ["city", details.city],
                  ["country", details.country],
                ] as const
              ).map(([key, value]) => (
                <div key={key} className="grid grid-cols-[72px_1fr] gap-2">
                  <dt className="text-muted">{t.profile[key]}</dt>
                  <dd className={`break-words ${value ? "" : "text-muted"}`}>
                    {value ?? t.profile.notAdded}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <form
          className="flex flex-col gap-3 border-t border-line pt-4"
          onSubmit={save}
        >
          <fieldset className="grid grid-cols-2 gap-x-3">
            <legend className="mb-1 font-bold">{u.roles}</legend>
            {ROLES.map((role) => (
              <label
                key={role}
                className="flex min-h-11 items-center gap-2.5 has-disabled:opacity-55"
              >
                <input
                  type="checkbox"
                  className="size-[18px] flex-none accent-btn"
                  checked={chosen.includes(role)}
                  // Only an Owner may give or remove the Owner role.
                  disabled={busy || (role === "owner" && me.role !== "owner")}
                  onChange={(event) =>
                    setChosen((now) =>
                      event.target.checked
                        ? [...now, role]
                        : now.filter((item) => item !== role),
                    )
                  }
                />
                {t.roles[role]}
              </label>
            ))}
          </fieldset>
          <button
            type="submit"
            className="btn btn-compact disabled:opacity-50"
            disabled={busy || !changed}
          >
            {u.save}
          </button>
        </form>

        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <h4 className="font-bold">{u.password}</h4>
          <p className="text-sm text-muted">{invite ? u.inviteHint : u.resetHint}</p>
          <button
            type="button"
            className="btn-ghost disabled:opacity-50"
            onClick={() => {
              onReset();
              setCooling(true);
              window.setTimeout(() => setCooling(false), 60_000);
            }}
            disabled={busy || cooling || user.status !== "active"}
          >
            {invite ? u.inviteSend : u.resetSend}
          </button>
        </div>
      </div>
    </dialog>
  );
}
