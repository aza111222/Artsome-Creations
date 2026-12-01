"use client";

import { useState, type FormEvent } from "react";
import { Field } from "@/components/auth/auth-parts";
import { useLanguage } from "@/lib/i18n";
import { profileError, type Details } from "@/lib/profile";
import { createClient } from "@/lib/supabase/client";

export type DetailsGroup = "personal" | "address" | "all";

type Props = {
  userId: string;
  name: string;
  details: Details;
  /** Which fields to show. The other group is sent unchanged. */
  group: DetailsGroup;
  onDone: (error: ReturnType<typeof profileError> | null) => void;
  onCancel: () => void;
};

/** Edits one group of fields and saves everything through the database function. */
export function DetailsForm({ userId, name, details, group, onDone, onCancel }: Props) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const p = t.profile;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const get = (key: string, fallback: string | null) => (form.has(key) ? String(form.get(key)) : (fallback ?? ""));
    setBusy(true);
    try {
      const { error } = await createClient().rpc("save_profile_details", {
        p_user: userId,
        p_name: get("name", name),
        p_phone: get("phone", details.phone),
        p_address: get("address", details.address),
        p_city: get("city", details.city),
        p_country: get("country", details.country),
      });
      onDone(error ? profileError(error) : null);
    } catch {
      onDone("unknown");
    }
    setBusy(false);
  }

  return (
    <form className="enter flex flex-col gap-4" onSubmit={save}>
      <div className={`grid gap-4 ${group === "all" ? "" : "sm:grid-cols-2"}`}>
        {group !== "address" ? (
          <>
            <Field label={p.name} name="name" defaultValue={name} maxLength={80} pattern=".*\S.*" autoComplete="name" />
            <Field label={p.phone} name="phone" type="tel" defaultValue={details.phone ?? ""} placeholder="+92 300 0000000" required={false} maxLength={25} autoComplete="tel" />
          </>
        ) : null}
        {group !== "personal" ? (
          <>
            <Field label={p.address} name="address" defaultValue={details.address ?? ""} required={false} maxLength={200} autoComplete="street-address" />
            <Field label={p.city} name="city" defaultValue={details.city ?? ""} required={false} maxLength={80} autoComplete="address-level2" />
            <Field label={p.country} name="country" defaultValue={details.country ?? ""} required={false} maxLength={80} autoComplete="country-name" />
          </>
        ) : null}
      </div>
      <div className="flex justify-end gap-2.5">
        <button type="button" className="btn-ghost" onClick={onCancel}>{p.cancel}</button>
        <button type="submit" className="btn btn-compact disabled:opacity-60" disabled={busy}>{busy ? t.login.working : p.save}</button>
      </div>
    </form>
  );
}
