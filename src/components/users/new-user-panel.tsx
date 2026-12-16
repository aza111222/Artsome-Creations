"use client";

import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useCurrentUser } from "@/components/current-user";
import { SideSheet } from "@/components/shell/side-sheet";
import { useLanguage } from "@/lib/i18n";
import { parseInvite, type InviteError } from "@/lib/invite";
import { ROLES, type Role } from "@/lib/roles";

/** Owner or Admin adds a person: name, email, roles. The person gets an email to choose a password. */
export function NewUserPanel({ onClose, onAdded }: { onClose: () => void; onAdded: (mailSent: boolean) => void }) {
  const { t } = useLanguage();
  const me = useCurrentUser();
  const n = t.users.newUser;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<Role[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<InviteError | null>(null);

  const check = parseInvite({ email, name, roles });
  // Each box shows its own problem, not only the first one.
  const bad = {
    emailInvalid: !parseInvite({ email, name: "x", roles: ["client"] }).ok,
    nameRequired: name.trim() === "",
    rolesRequired: roles.length === 0,
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    setError(null);
    if (busy || !check.ok) return;
    setBusy(true);
    try {
      const response = await fetch("/api/users/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(check.value),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: InviteError; mailSent?: boolean };
      if (response.ok) return void onAdded(body.mailSent !== false);
      setError(body.error ?? "unknown");
    } catch {
      setError("unknown");
    }
    setBusy(false);
  }

  const show = (when: boolean, text: string) =>
    tried && when ? <span className="text-sm font-bold text-accent">{text}</span> : null;

  return (
    <SideSheet label={n.title} onClosed={onClose}>
      {(close) => (
        <>
          <div className="flex items-center gap-3">
            <h2 tabIndex={-1} className="mr-auto text-xl outline-none">{n.title}</h2>
            <button type="button" className="btn-icon" onClick={close} aria-label={t.common.close}>
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <p className="text-sm text-muted">{n.hint}</p>

          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {t.users.name}
              <input className="field font-normal" value={name} maxLength={80} autoComplete="off" aria-invalid={tried && bad.nameRequired} onChange={(e) => setName(e.target.value)} />
              {show(bad.nameRequired, n.errors.nameRequired)}
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              {n.email}
              <input className="field font-normal" type="email" inputMode="email" autoComplete="off" value={email} maxLength={254} aria-invalid={tried && bad.emailInvalid} onChange={(e) => setEmail(e.target.value)} />
              {show(bad.emailInvalid, n.errors.emailInvalid)}
            </label>
            <fieldset className="grid grid-cols-2 gap-x-3">
              <legend className="mb-1 text-sm font-semibold">{t.users.roles}</legend>
              {ROLES.map((role) => (
                <label key={role} className="flex min-h-11 items-center gap-2.5 has-disabled:opacity-55">
                  <input
                    type="checkbox"
                    className="size-[18px] flex-none accent-btn"
                    checked={roles.includes(role)}
                    // Only an Owner may give the Owner role.
                    disabled={busy || (role === "owner" && me.role !== "owner")}
                    onChange={(e) => setRoles((now) => (e.target.checked ? [...now, role] : now.filter((item) => item !== role)))}
                  />
                  {t.roles[role]}
                </label>
              ))}
              <span className="col-span-2">{show(bad.rolesRequired, n.errors.rolesRequired)}</span>
            </fieldset>

            {error ? <p role="alert" className="rounded-[10px] bg-soft p-3.5">{n.errors[error]}</p> : null}

            <div className="mt-auto flex justify-end gap-2.5">
              <button type="button" className="btn-ghost" onClick={close} disabled={busy}>{t.users.cancel}</button>
              <button type="submit" className="btn btn-compact disabled:opacity-60" disabled={busy}>{busy ? n.adding : n.add}</button>
            </div>
          </form>
        </>
      )}
    </SideSheet>
  );
}
