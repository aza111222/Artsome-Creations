"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Field, Notice } from "@/components/auth/auth-parts";
import { authMessage, type AuthMessage } from "@/lib/auth-errors";
import { useLanguage } from "@/lib/i18n";
import type { Dictionary } from "@/lib/i18n/en";
import { initials, type Details } from "@/lib/profile";
import type { Role } from "@/lib/roles";
import { createClient } from "@/lib/supabase/client";
import { DetailsForm, type DetailsGroup } from "./details-form";
import { SlideGroup } from "@/lib/motion";

type Props = { userId: string; name: string; email: string; newEmail: string | null; roles: Role[]; details: Details };
type SecurityMessage = "emailSent" | "passwordChanged" | AuthMessage;

export function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-[14px] border border-line bg-card p-5 md:p-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h3 className="text-lg">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Item({ label, value, empty }: { label: string; value: string | null; empty: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`break-words ${value ? "font-semibold" : "text-muted"}`}>{value ?? empty}</dd>
    </div>
  );
}

export function ProfilePage({ userId, name, email, newEmail, roles, details }: Props) {
  const { t } = useLanguage();
  const router = useRouter();
  const p = t.profile;
  const [tab, setTab] = useState<"profile" | "security">("profile");
  const [editing, setEditing] = useState<DetailsGroup | null>(null);
  const [status, setStatus] = useState<"saved" | keyof Dictionary["profile"]["errors"] | null>(null);
  const [message, setMessage] = useState<SecurityMessage | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(event: FormEvent<HTMLFormElement>, action: (form: FormData) => Promise<SecurityMessage | null>) {
    event.preventDefault();
    if (busy) return;
    const target = event.currentTarget;
    setBusy(true);
    setMessage(null);
    try {
      const result = await action(new FormData(target));
      setMessage(result);
      if (result === "emailSent" || result === "passwordChanged") target.reset();
      if (result === "emailSent") router.refresh();
    } catch {
      setMessage("offline");
    }
    setBusy(false);
  }

  const changeEmail = (event: FormEvent<HTMLFormElement>) =>
    run(event, async (form) => {
      const { error } = await createClient().auth.updateUser({ email: String(form.get("email")).trim() });
      return error ? authMessage(error) : "emailSent";
    });

  const changePassword = (event: FormEvent<HTMLFormElement>) =>
    run(event, async (form) => {
      const password = String(form.get("password"));
      // Caught here, before anything is sent.
      if (password !== form.get("confirm")) return "mismatch";
      const { error } = await createClient().auth.updateUser({ password });
      return error ? authMessage(error) : "passwordChanged";
    });

  const [visible, setVisible] = useState(false);
  const type = visible ? "text" : "password";
  const edit = (group: DetailsGroup) => (
    <button type="button" className="btn-ghost" onClick={() => { setEditing(group); setStatus(null); }}>{p.edit}</button>
  );
  const done = (error: Exclude<typeof status, "saved" | null> | null) => {
    setStatus(error ?? "saved");
    if (!error) {
      setEditing(null);
      router.refresh();
    }
  };
  const securityText = message ? (message === "emailSent" || message === "passwordChanged" ? p[message] : t.authErrors[message]) : null;

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-4">
      <SlideGroup kind="line" active={tab} className="flex gap-7 border-b border-line">
        {(["profile", "security"] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={tab === item}
            className="-mb-px min-h-11 border-b-2 border-transparent font-bold text-muted aria-pressed:border-btn aria-pressed:text-accent"
            onClick={() => setTab(item)}
          >
            {p[item === "profile" ? "tabProfile" : "tabSecurity"]}
          </button>
        ))}
      </SlideGroup>

      {tab === "profile" ? (
        <>
          <div role="status" className="empty:hidden">
            {status === "saved" ? (
              <p className="enter flex items-center gap-2 font-bold text-accent"><Check aria-hidden className="size-5" />{p.saved}</p>
            ) : status ? (
              <p className="enter rounded-[10px] bg-soft p-3.5">{p.errors[status]}</p>
            ) : null}
          </div>
          <section className="flex items-center gap-4 rounded-[14px] border border-line bg-card p-5 md:p-6">
            <span aria-hidden className="flex size-[72px] flex-none items-center justify-center rounded-2xl bg-soft font-[family-name:var(--font-display)] text-2xl font-semibold text-accent">
              {initials(name)}
            </span>
            <div className="min-w-0 break-words">
              <h2 className="text-2xl">{name}</h2>
              <p className="text-muted">{roles.map((role) => t.roles[role]).join(", ")}</p>
              {details.city || details.country ? <p className="text-sm text-muted">{[details.city, details.country].filter(Boolean).join(", ")}</p> : null}
            </div>
          </section>

          <Card title={p.personal} action={editing === "personal" ? undefined : edit("personal")}>
            {editing === "personal" ? (
              <DetailsForm userId={userId} name={name} details={details} group="personal" onDone={done} onCancel={() => setEditing(null)} />
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <Item label={p.name} value={name} empty={p.notAdded} />
                <Item label={p.email} value={email} empty={p.notAdded} />
                <Item label={p.phone} value={details.phone} empty={p.notAdded} />
              </dl>
            )}
          </Card>
          <Card title={p.addressTitle} action={editing === "address" ? undefined : edit("address")}>
            {editing === "address" ? (
              <DetailsForm userId={userId} name={name} details={details} group="address" onDone={done} onCancel={() => setEditing(null)} />
            ) : (
              <dl className="grid gap-4 sm:grid-cols-2">
                <Item label={p.address} value={details.address} empty={p.notAdded} />
                <Item label={p.city} value={details.city} empty={p.notAdded} />
                <Item label={p.country} value={details.country} empty={p.notAdded} />
              </dl>
            )}
          </Card>
        </>
      ) : (
        <>
          <Card title={p.email}>
            {newEmail ? (
              <div role="status" className="rounded-[10px] bg-soft p-3.5">
                <p className="font-bold">{p.pendingTitle}</p>
                <p className="text-sm break-words">{p.pendingBody.replace("{email}", newEmail)}</p>
              </div>
            ) : null}
            <form className="flex flex-col gap-4" onSubmit={changeEmail}>
              <Field label={p.newEmail} type="email" name="email" autoComplete="email" spellCheck={false} placeholder="name@example.com" hint={p.emailHint} />
              <Notice>{securityText && (message === "emailSent" || (message && message !== "passwordChanged" && message !== "mismatch")) ? securityText : null}</Notice>
              <button type="submit" className="btn btn-compact self-end disabled:opacity-60" disabled={busy}>{busy ? t.login.working : p.sendConfirm}</button>
            </form>
          </Card>
          <Card title={p.password}>
            <form className="flex flex-col gap-4" onSubmit={changePassword}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.account.newPassword} type={type} name="password" autoComplete="new-password" spellCheck={false} minLength={8} hint={t.login.passwordHint} />
                <Field label={t.account.confirmPassword} type={type} name="confirm" autoComplete="new-password" spellCheck={false} aria-invalid={message === "mismatch"} />
              </div>
              <label className="flex min-h-11 items-center gap-2.5">
                <input type="checkbox" className="size-[18px] accent-btn" checked={visible} onChange={(event) => setVisible(event.target.checked)} />
                {t.account.showPassword}
              </label>
              <Notice>{securityText && (message === "passwordChanged" || message === "mismatch") ? securityText : null}</Notice>
              <button type="submit" className="btn btn-compact self-end disabled:opacity-60" disabled={busy}>{busy ? t.login.working : p.changePassword}</button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
